// src/hooks/use-compare-data.ts
// Encapsulates data loading, BT map building, pair generation, judgement saving,
// and rater identification for the Compare page.

import { useEffect, useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { db, Assignment, AssignmentMeta, Text, Judgement } from "@/lib/db";
import { generatePairs, type Pair } from "@/lib/pairing";
import { calculateBradleyTerry } from "@/lib/bradley-terry";
import { getEffectiveJudgements } from "@/lib/effective-judgements";
import { assessReliability, ReliabilityAssessment } from "@/lib/reliability";
import { useToast } from "@/hooks/use-toast";
import { displayOrder } from "@/lib/display-order";
import { pairKey } from "@/lib/utils";
import { assignmentNameKey, currentName, legacySlug, ownIdKey, senderKey, slug } from "@/lib/rater-id";
import { MIN_BASE, SE_RELIABLE, DEFAULT_COMPARISONS_PER_TEXT, DEFAULT_BATCH_SIZE } from "@/lib/constants";

// ─── BT Maps helper ───
async function buildBTMaps(assignmentId: number, raterId: string) {
  const texts = await db.texts.where("assignmentId").equals(assignmentId).toArray();
  const all = await db.judgements.where("assignmentId").equals(assignmentId).toArray();
  const judgements = getEffectiveJudgements(all);
  const bt = calculateBradleyTerry(texts, judgements, 0.3);
  const theta = new Map<number, number>(bt.map((r) => [r.textId, r.theta]));
  const se = new Map<number, number>(bt.map((r) => [r.textId, r.standardError]));
  // Advies en voortgang rekenen zoals het resultatenscherm, anders spreken de schermen elkaar tegen
  const finalFit = calculateBradleyTerry(texts, judgements, 0.1);

  // Per beoordelaar telt alleen het nieuwste oordeel en een eindoordeel gaat voor: nog eens kiezen voegt niets toe
  const donePairs = new Set(
    all.filter((j) => j.raterId === raterId || j.isFinal).map((j) => pairKey(j.textAId, j.textBId)),
  );

  const exposures = new Array(texts.length).fill(0);
  const id2idx = new Map<number, number>(texts.map((t, i) => [t.id!, i]));
  for (const j of judgements) {
    const ia = id2idx.get(j.textAId);
    const ib = id2idx.get(j.textBId);
    if (ia != null) exposures[ia]++;
    if (ib != null) exposures[ib]++;
  }

  return { texts, judgements, all, theta, se, donePairs, exposures, finalFit };
}

function calculateDynamicBatchSize(texts: Text[], seMap: Map<number, number>, exposures: number[]): number {
  const needWork = texts.filter((t, idx) => {
    const se = seMap.get(t.id!) ?? Infinity;
    return exposures[idx] < MIN_BASE || se > SE_RELIABLE;
  }).length;
  const ratio = needWork / texts.length;
  if (ratio <= 0.3) return Math.max(2, Math.ceil(needWork * 2));
  return DEFAULT_BATCH_SIZE;
}

/** Nooit een paar uit donePairs; leeg betekent dat deze beoordelaar klaar is */
function nextPairs(
  texts: Text[],
  judgements: Judgement[],
  targetPerText: number,
  batch: number,
  bt: { theta: Map<number, number>; se: Map<number, number> },
  open: Pair[],
  donePairs: Set<string>,
  isReliable: boolean,
): Pair[] {
  const options = () => ({
    targetComparisonsPerText: targetPerText,
    batchSize: batch,
    bt,
    judgedPairsCounts: new Map([...donePairs].map((k) => [k, Infinity])),
  });

  const pairs = generatePairs(texts, judgements, options());
  if (pairs.length > 0) return pairs;

  // Paren die alleen collega's al beoordeelden
  const shared = generatePairs(texts, judgements, { ...options(), allowRepeats: true, maxPairRejudgements: Infinity });
  if (shared.length > 0 || isReliable) return shared;

  // De paarkeuze is klaar maar de uitslag nog niet betrouwbaar: de overige paren, de spannendste eerst
  const gap = (p: Pair) => Math.abs((bt.theta.get(p.textA.id!) ?? 0) - (bt.theta.get(p.textB.id!) ?? 0));
  return [...open].sort((a, b) => gap(a) - gap(b)).slice(0, batch);
}

// ─── Rater identification ───

export function useRaterIdentification(assignmentId?: number) {
  const [raterName, setRaterName] = useState<string>(() => currentName(assignmentId));
  const [raterNameInput, setRaterNameInput] = useState('');
  const [promptOpen, setShowRaterPrompt] = useState(() => !currentName(assignmentId));

  // Een eigen id per naam gaat voor. Wie geen naam invult krijgt er een, zodat twee naamloze docenten
  // niet als één tellen; bij een latere naam verhuist het mee, anders telt dezelfde docent dubbel.
  const ownId = localStorage.getItem(ownIdKey(raterName));
  const isAnonymous = slug(raterName) === 'docent' && !!ownId;
  const raterId = !raterName ? 'rater-anon' : ownId ?? `rater-${legacySlug(raterName)}`;
  // Wie dezelfde naam heeft als de afzender, moet eerst een andere kiezen: anders telt maar een van beiden
  const senderName = assignmentId ? localStorage.getItem(senderKey(assignmentId)) : null;
  const takenBySender = (name: string) => !!senderName && slug(name) === slug(senderName);
  const showRaterPrompt = promptOpen || (!isAnonymous && takenBySender(raterName));

  const handleRaterNameSubmit = useCallback((nameOverride?: string): void | Promise<void> => {
    const typed = (nameOverride ?? raterNameInput).trim();
    const name = typed || 'Docent';
    const clashed = !isAnonymous && takenBySender(raterName);
    if (typed && takenBySender(typed)) return;
    // Wie zonder naam oordeelde en er nu een invult, heet overal zo: het id verhuist mee
    const renamesAnonymous = isAnonymous && slug(name) !== 'docent';
    const finish = () => {
      setRaterName(name);
      // Bij een ontvangen opdracht geldt de andere naam alleen daar, niet voor je eigen opdrachten
      if (assignmentId && (senderName || localStorage.getItem(assignmentNameKey(assignmentId)))) {
        localStorage.setItem(assignmentNameKey(assignmentId), name);
        if (renamesAnonymous || !localStorage.getItem('raterName')) localStorage.setItem('raterName', name);
      } else {
        localStorage.setItem('raterName', name);
      }
      setShowRaterPrompt(false);
    };
    if ((!raterName || clashed) && !typed) {
      if (!localStorage.getItem(ownIdKey(name))) localStorage.setItem(ownIdKey(name), `rater-docent-${crypto.randomUUID()}`);
    } else if (renamesAnonymous) {
      localStorage.setItem(ownIdKey(name), raterId);
      localStorage.removeItem(ownIdKey('Docent'));
      db.judgements.where('raterId').equals(raterId).modify({ raterName: name })
        .catch((error) => console.error('Rename judgements error:', error));
    } else if (typed && !localStorage.getItem(ownIdKey(name)) && legacySlug(name) !== slug(name)) {
      // Een nieuwe naam houdt accenten en ander schrift; wie hier al onder het oude id oordeelde, houdt dat
      const legacy = `rater-${legacySlug(name)}`;
      return db.judgements.where('raterId').equals(legacy)
        .filter(j => j.raterName?.trim().toLowerCase() === name.toLowerCase()).count()
        .then(used => {
          localStorage.setItem(ownIdKey(name), used ? legacy : `rater-${slug(name)}`);
          finish();
        });
    }
    finish();
  }, [raterNameInput, raterName, raterId, isAnonymous, assignmentId, senderName]); // eslint-disable-line react-hooks/exhaustive-deps

  // De huidige naam blijft gelden tot er een andere is ingevuld
  const resetRaterPrompt = useCallback(() => {
    setRaterNameInput(isAnonymous ? '' : raterName);
    setShowRaterPrompt(true);
  }, [raterName, isAnonymous]);

  return { raterName, raterId, isAnonymous, senderName, takenBySender, raterNameInput, setRaterNameInput, showRaterPrompt, handleRaterNameSubmit, resetRaterPrompt };
}

// ─── Main Compare data hook ───
export function useCompareData(raterId: string, raterName: string) {
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [assignmentMeta, setAssignmentMeta] = useState<AssignmentMeta | null>(null);
  const [allTexts, setAllTexts] = useState<Text[]>([]);
  const [pairs, setPairs] = useState<ReturnType<typeof generatePairs>>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [totalJudgements, setTotalJudgements] = useState(0);
  const [expectedTotal, setExpectedTotal] = useState(0);
  const [reliabilityAdvice, setReliabilityAdvice] = useState<ReliabilityAssessment | null>(null);
  const [tieRate, setTieRate] = useState(0);
  const [textProgress, setTextProgress] = useState<Array<{
    textId: number;
    name: string;
    comparisons: number;
    se: number;
    status: 'reliable' | 'almost' | 'needsWork';
  }>>([]);
  const [myJudgements, setMyJudgements] = useState<Judgement[]>([]);
  const [lastJudgementId, setLastJudgementId] = useState<number | null>(null);
  const [settledPairs, setSettledPairs] = useState<Set<string>>(new Set()); // paren met een eindoordeel

  // Shared logic for loading BT maps, reliability, tie rate, and generating pairs
  const loadPairsFromBT = useCallback(async (id: number, assign: Assignment) => {
    const { texts, judgements, all, theta, se, donePairs, exposures, finalFit } = await buildBTMaps(id, raterId);
    setAllTexts(texts);

    const open = texts
      .flatMap((textA, i) => texts.slice(i + 1).map((textB) => ({ textA, textB })))
      .filter((p) => !donePairs.has(pairKey(p.textA.id!, p.textB.id!)));

    // Elke vergelijking telt voor twee teksten, en meer dan de overgebleven paren kan niet
    const targetPerText = assign.numComparisons || DEFAULT_COMPARISONS_PER_TEXT;
    setTotalJudgements(judgements.length);
    setExpectedTotal(Math.min(Math.ceil((texts.length * targetPerText) / 2), judgements.length + open.length));

    const batch = calculateDynamicBatchSize(texts, se, exposures);
    const advice = assessReliability(finalFit, texts, judgements);
    setReliabilityAdvice(advice);

    // Per-text progress (PLAN-10)
    const id2idx = new Map<number, number>(texts.map((t, i) => [t.id!, i]));
    const finalSE = new Map<number, number>(finalFit.map((r) => [r.textId, r.standardError]));
    setTextProgress(
      texts.map((t) => {
        const tSE = finalSE.get(t.id!) ?? Infinity;
        const idx = id2idx.get(t.id!)!;
        const comps = exposures[idx] ?? 0;
        let status: 'reliable' | 'almost' | 'needsWork';
        if (Number.isFinite(tSE) && tSE <= SE_RELIABLE) status = 'reliable';
        else if (Number.isFinite(tSE) && tSE <= 1.0) status = 'almost';
        else status = 'needsWork';
        return { textId: t.id!, name: t.anonymizedName, comparisons: comps, se: tSE, status };
      }).sort((a, b) => b.se - a.se) // worst first
    );

    // My judgements for review dialog + tie rate (PLAN-9, PLAN-19)
    setSettledPairs(new Set(all.filter(j => j.isFinal).map(j => pairKey(j.textAId, j.textBId))));
    const myRaterJudgements = all.filter(j => j.raterId === raterId && !j.isFinal);
    if (myRaterJudgements.length >= 5) {
      const ties = myRaterJudgements.filter(j => j.winner === 'EQUAL').length;
      setTieRate(ties / myRaterJudgements.length);
    }

    // Deduplicate per pair, keeping newest (for review dialog)
    const myEffective = new Map<string, Judgement>();
    for (const j of myRaterJudgements) {
      const pk = pairKey(j.textAId, j.textBId);
      const prev = myEffective.get(pk);
      if (!prev || j.createdAt > prev.createdAt) {
        myEffective.set(pk, j);
      }
    }
    setMyJudgements(
      Array.from(myEffective.values()).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    );

    const newPairs = nextPairs(texts, judgements, targetPerText, batch, { theta, se }, open, donePairs, advice.isReliable);
    setPairs(newPairs);
    setCurrentIndex(0);

    return { texts, newPairs };
  }, [raterId]);

  // Initial load
  const loadData = useCallback(async () => {
    try {
      const id = Number(assignmentId);
      if (!Number.isFinite(id)) {
        toast({ title: "Ongeldige opdracht", variant: "destructive" });
        navigate("/");
        return;
      }

      const assign = await db.assignments.get(id);
      if (!assign) {
        toast({ title: "Opdracht niet gevonden", variant: "destructive" });
        navigate("/");
        return;
      }
      setAssignment(assign);

      let meta = await db.assignmentMeta.get(id);
      if (!meta) {
        meta = { assignmentId: id, judgementMode: "accumulate", seRepeatThreshold: 1.0 };
        await db.assignmentMeta.put(meta);
      }
      setAssignmentMeta(meta);

      const { texts } = await loadPairsFromBT(id, assign);

      if (!texts || texts.length < 2) {
        toast({ title: "Onvoldoende teksten", description: "Minimaal twee teksten nodig om te vergelijken.", variant: "destructive" });
        navigate("/");
        return;
      }

      setLoading(false);
    } catch (error) {
      console.error("Load error:", error);
      toast({ title: "Fout bij laden", variant: "destructive" });
      navigate("/");
    }
  }, [assignmentId, navigate, toast, loadPairsFromBT]);

  // Reload pairs after a judgement
  const reloadPairs = useCallback(async () => {
    if (!assignment) return;
    await loadPairsFromBT(assignment.id!, assignment);
  }, [assignment, loadPairsFromBT]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Save judgement
  const handleJudgement = useCallback(
    async (winner: "A" | "B" | "EQUAL", commentLeft: string, commentRight: string, isFinal: boolean) => {
      if (!pairs[currentIndex] || !assignment || !assignmentMeta || saving) return;

      const pair = pairs[currentIndex];

      const { leftIsA } = displayOrder(pair.textA, pair.textB, raterId);

      try {
        setSaving(true);

        const pk = [pair.textA.id!, pair.textB.id!].sort((a, b) => a - b).join("-");
        const commentA = leftIsA ? commentLeft.trim() : commentRight.trim();
        const commentB = leftIsA ? commentRight.trim() : commentLeft.trim();

        const now = new Date();
        const newId = await db.judgements.add({
          assignmentId: assignment.id!,
          textAId: pair.textA.id!,
          textBId: pair.textB.id!,
          winner,
          commentA: commentA || undefined,
          commentB: commentB || undefined,
          createdAt: now,
          raterId,
          raterName: raterName || undefined,
          source: "human",
          isFinal: assignmentMeta.judgementMode === "moderate" ? isFinal : false,
          pairKey: pk,
        });

        setLastJudgementId(newId as number);

        // Update myJudgements inline (PLAN-19)
        setMyJudgements(prev => [{
          id: newId as number, assignmentId: assignment.id!, textAId: pair.textA.id!,
          textBId: pair.textB.id!, winner, commentA: commentA || undefined,
          commentB: commentB || undefined, createdAt: now, raterId,
          raterName: raterName || undefined, source: "human" as const, pairKey: pk,
        }, ...prev.filter(j => pairKey(j.textAId, j.textBId) !== pk)]);

        setTotalJudgements((prev) => prev + 1);

        if (currentIndex < pairs.length - 1) {
          setCurrentIndex((i) => i + 1);
        } else {
          await reloadPairs();
        }
        return true;
      } catch (error) {
        console.error("Save judgement error:", error);
        toast({ title: "Fout bij opslaan", variant: "destructive" });
      } finally {
        setSaving(false);
      }
    },
    [assignment, assignmentMeta, currentIndex, pairs, reloadPairs, saving, toast, raterId, raterName],
  );

  // Save a manually chosen pair judgement
  const saveManualJudgement = useCallback(
    async (
      textAId: number,
      textBId: number,
      winner: "A" | "B" | "EQUAL",
      commentA: string,
      commentB: string,
      isFinal: boolean,
      supersedesJudgementId?: number,
    ) => {
      if (!assignment || !assignmentMeta || saving) return;
      try {
        setSaving(true);
        const pk = pairKey(textAId, textBId);

        const now = new Date();
        const newId = await db.judgements.add({
          assignmentId: assignment.id!,
          textAId,
          textBId,
          winner,
          commentA: commentA.trim() || undefined,
          commentB: commentB.trim() || undefined,
          createdAt: now,
          raterId,
          raterName: raterName || undefined,
          source: "human",
          isFinal: assignmentMeta.judgementMode === "moderate" ? isFinal : false,
          pairKey: pk,
          supersedesJudgementId: supersedesJudgementId || undefined,
        });

        setLastJudgementId(newId as number);
        await reloadPairs();
        return true;
      } catch (error) {
        console.error("Save manual judgement error:", error);
        toast({ title: "Fout bij opslaan", variant: "destructive" });
      } finally {
        setSaving(false);
      }
    },
    [assignment, assignmentMeta, saving, reloadPairs, toast, raterId, raterName],
  );

  // Undo last judgement (PLAN-19)
  const undoLastJudgement = useCallback(async (judgementId: number) => {
    try {
      await db.judgements.delete(judgementId);
      setLastJudgementId(null);
      await reloadPairs();
    } catch (error) {
      console.error("Undo error:", error);
      toast({ title: "Fout bij ongedaan maken", variant: "destructive" });
    }
  }, [reloadPairs, toast]);

  return {
    assignment,
    allTexts,
    pairs,
    currentIndex,
    loading,
    saving,
    totalJudgements,
    expectedTotal,
    reliabilityAdvice,
    tieRate,
    textProgress,
    myJudgements,
    settledPairs,
    lastJudgementId,
    handleJudgement,
    saveManualJudgement,
    undoLastJudgement,
    loadData,
  };
}
