// src/hooks/use-compare-data.ts
// Encapsulates data loading, BT map building, pair generation, judgement saving,
// and rater identification for the Compare page.

import { useEffect, useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { keepWork } from "@/lib/keep-storage";
import { db, Assignment, AssignmentMeta, Text, Judgement } from "@/lib/db";
import { generatePairs, type Pair } from "@/lib/pairing";
import { calculateBradleyTerry } from "@/lib/bradley-terry";
import { getEffectiveJudgements } from "@/lib/effective-judgements";
import { assessReliability, ReliabilityAssessment } from "@/lib/reliability";
import { useToast } from "@/hooks/use-toast";
import { displayOrder } from "@/lib/display-order";
import { pairKey } from "@/lib/utils";
import { assignmentNameKey, currentName, legacySlug, ownIdKey, raterIdFor, senderKey, slug } from "@/lib/rater-id";
import { isConnected } from "@/lib/graph";
import { isReceived } from "@/lib/shared-file";
import { hasLink, sendsItself } from "@/lib/share-link";
import { countNotBackedUp } from "@/lib/backup";
import { leastPerText, perTextOf, ratersPlanned } from "@/lib/per-text";
import { comparisonAdvice, countRaters, freeChoices, getProgress, helpfulPairs, whatHelps } from "@/lib/reliability-status";
import { DEFAULT_BATCH_SIZE } from "@/lib/constants";

// ─── BT Maps helper ───
async function buildBTMaps(assignmentId: number) {
  const texts = await db.texts.where("assignmentId").equals(assignmentId).toArray();
  const all = await db.judgements.where("assignmentId").equals(assignmentId).toArray();
  const judgements = getEffectiveJudgements(all);
  const bt = calculateBradleyTerry(texts, judgements, 0.3);
  const theta = new Map<number, number>(bt.map((r) => [r.textId, r.theta]));
  const se = new Map<number, number>(bt.map((r) => [r.textId, r.standardError]));
  // Advies en voortgang rekenen zoals het resultatenscherm, anders spreken de schermen elkaar tegen
  const finalFit = calculateBradleyTerry(texts, judgements, 0.1);

  return { texts, all, theta, se, finalFit };
}

export function calculateDynamicBatchSize(exposures: number[], perText: number): number {
  const needWork = exposures.filter((count) => count < perText).length;
  const ratio = needWork / exposures.length;
  if (ratio <= 0.3) return Math.max(2, Math.ceil(needWork * 2));
  return DEFAULT_BATCH_SIZE;
}

/** Nooit een paar uit donePairs; leeg betekent dat deze beoordelaar klaar is */
export function nextPairs(
  texts: Text[],
  judgements: Judgement[],
  exposures: number[],
  batch: number,
  bt: { theta: Map<number, number>; se: Map<number, number> },
  open: Pair[],
  donePairs: Set<string>,
  perText: number,
  least = leastPerText(perText),
): Pair[] {
  const options = () => ({
    perText,
    batchSize: batch,
    bt,
    judgedPairsCounts: new Map([...donePairs].map((k) => [k, Infinity])),
  });

  const gap = (p: Pair) => Math.abs((bt.theta.get(p.textA.id!) ?? 0) - (bt.theta.get(p.textB.id!) ?? 0));
  const byGap = helpfulPairs(texts, judgements, exposures, [...open].sort((a, b) => gap(a) - gap(b)), perText, least);
  const withTextBelow = (limit: number) => {
    const ids = new Set(texts.filter((_, i) => exposures[i] < limit).map((t) => t.id!));
    return (p: Pair) => ids.has(p.textA.id!) || ids.has(p.textB.id!);
  };

  if (byGap.length === 0) return [];
  const connected = isConnected(texts, judgements);

  // Alleen nog paren met een tekst die achterblijft of losstaat
  const undone = (texts.length * (texts.length - 1)) / 2 - donePairs.size; // open is al beperkt tot de paren die helpen
  if (byGap.length < undone || connected && exposures.reduce((a, b) => a + b, 0) >= texts.length * perText) {
    return byGap.slice(0, 1); // elke keuze verandert welke tekst het verst achterblijft
  }
  const left = Math.max(1, freeChoices(exposures, perText, least));

  const pairs = generatePairs(texts, judgements, options());
  if (pairs.length > 0) return pairs.slice(0, left);

  // Paren die alleen collega's al beoordeelden
  const shared = generatePairs(texts, judgements, { ...options(), allowRepeats: true, maxPairRejudgements: Infinity });
  if (shared.length > 0) return shared.slice(0, left);

  // De paarkeuze slaat uitersten tegen elkaar over. Is de norm dan nog niet gehaald: de overige paren, eerst die met
  // een tekst die achterblijft, dan de spannendste
  const short = withTextBelow(perText);
  return [...byGap.filter(short), ...byGap.filter((p) => !short(p))].slice(0, Math.min(batch, left));
}

// ─── Rater identification ───

export function useRaterIdentification(assignmentId?: number) {
  const [raterName, setRaterName] = useState<string>(() => currentName(assignmentId));
  const [raterNameInput, setRaterNameInput] = useState('');
  const [promptOpen, setShowRaterPrompt] = useState(() => !currentName(assignmentId));

  // Wie geen naam invult krijgt er een, zodat twee naamloze docenten
  // niet als één tellen; bij een latere naam verhuist het mee, anders telt dezelfde docent dubbel.
  const ownId = localStorage.getItem(ownIdKey(raterName));
  const isAnonymous = slug(raterName) === 'docent' && !!ownId;
  const raterId = raterIdFor(raterName);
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
      db.texts.filter(t => !!t.remarks?.some(r => r.raterId === raterId))
        .modify(t => { t.remarks = t.remarks!.map(r => r.raterId === raterId ? { ...r, raterName: name } : r); })
        .catch((error) => console.error('Rename remarks error:', error));
      db.texts.filter(t => !!t.revision?.choices.some(c => c.raterId === raterId))
        .modify(t => { t.revision!.choices = t.revision!.choices.map(c => c.raterId === raterId ? { ...c, raterName: name } : c); })
        .catch((error) => console.error('Rename revision choices error:', error));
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
  const [guideline, setGuideline] = useState("");
  const [notBackedUp, setNotBackedUp] = useState(0);
  const [raterCount, setRaterCount] = useState(1);
  const [shareDone, setShareDone] = useState(false); // bij samen beoordelen: het eigen deel is klaar
  const [help, setHelp] = useState<ReturnType<typeof whatHelps>>({ text: "" });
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
  // queue: paren die eerst aan de beurt blijven, voor zover nog open
  const loadPairsFromBT = useCallback(async (id: number, queue: Pair[] = []) => {
    const { texts, all, theta, se, finalFit } = await buildBTMaps(id);
    setAllTexts(texts);
    const assign = await db.assignments.get(id);
    const perText = perTextOf(assign, texts.length);

    const { counted, counts: exposures, donePairs, open, expected, goal, shareDone: atShare } =
      getProgress(texts, all, raterId, perText, ratersPlanned(assign, texts.length));
    setShareDone(atShare);
    setTotalJudgements(counted.length);
    setExpectedTotal(expected);
    setRaterCount(countRaters(counted));
    setGuideline(comparisonAdvice(exposures, countRaters(counted), perText));
    setNotBackedUp(await countNotBackedUp(id));
    setHelp(whatHelps(texts, all, raterId, isReceived(id), perText, assign?.together, sendsItself(id) || hasLink(id)));

    const batch = calculateDynamicBatchSize(goal.counts, goal.perText);
    setReliabilityAdvice(assessReliability(finalFit, texts, counted, perText));

    // Per-text progress (PLAN-10)
    const id2idx = new Map<number, number>(texts.map((t, i) => [t.id!, i]));
    const finalSE = new Map<number, number>(finalFit.map((r) => [r.textId, r.standardError]));
    setTextProgress(
      texts.map((t) => {
        const tSE = finalSE.get(t.id!) ?? Infinity;
        const idx = id2idx.get(t.id!)!;
        const comps = exposures[idx] ?? 0;
        const status = comps >= perText ? 'reliable' as const : comps >= leastPerText(perText) ? 'almost' as const : 'needsWork' as const;
        return { textId: t.id!, name: t.anonymizedName, comparisons: comps, se: tSE, status };
      }).sort((a, b) => a.comparisons - b.comparisons || b.se - a.se) // worst first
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

    // Met de net gelezen teksten: alle paren delen dan hetzelfde object, zodat een gedraaid blad overal gedraaid is
    const fresh = (t: Text) => texts.find(x => x.id === t.id) ?? t;
    const kept = queue.filter(p => !donePairs.has(pairKey(p.textA.id!, p.textB.id!)))
      .map(p => ({ ...p, textA: fresh(p.textA), textB: fresh(p.textB) }));
    const newPairs = kept.length > 0 ? kept : nextPairs(texts, goal.judgements, goal.counts, batch, { theta, se }, open, donePairs, goal.perText, goal.least)
      .slice(0, expected - counted.length); // niet voorbij het eigen deel
    setPairs(newPairs);
    setCurrentIndex(0);

    return { texts, myEffective };
  }, [raterId]);

  // Initial load
  const loadData = useCallback(async () => {
    setLastJudgementId(null); // een andere beoordelaar maakt niet jouw oordeel ongedaan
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

      const { texts } = await loadPairsFromBT(id);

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
  const reloadPairs = useCallback(async (queue?: Pair[]) => {
    if (!assignment) return;
    return loadPairsFromBT(assignment.id!, queue);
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
        if (!assignment.practice) void keepWork();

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
        if (!assignment.practice) void keepWork();

        setLastJudgementId(newId as number);
        // Na herzien ga je verder waar je was, met wat je daar al typte
        await reloadPairs(supersedesJudgementId ? pairs.slice(currentIndex) : undefined);
        return true;
      } catch (error) {
        console.error("Save manual judgement error:", error);
        toast({ title: "Fout bij opslaan", variant: "destructive" });
      } finally {
        setSaving(false);
      }
    },
    [assignment, assignmentMeta, currentIndex, pairs, saving, reloadPairs, toast, raterId, raterName],
  );

  // Undo last judgement (PLAN-19). Hetzelfde paar komt terug; gold er een eerder oordeel, dan is dat earlier.
  const undoLastJudgement = useCallback(async (judgementId: number) => {
    if (saving) return;
    try {
      setSaving(true);
      const undone = await db.judgements.get(judgementId);
      await db.judgements.delete(judgementId);
      setLastJudgementId(null);
      const textA = allTexts.find(t => t.id === undone?.textAId);
      const textB = allTexts.find(t => t.id === undone?.textBId);
      const reloaded = await reloadPairs([...(textA && textB ? [{ textA, textB }] : []), ...pairs.slice(currentIndex)]);
      return undone && { undone, earlier: reloaded?.myEffective.get(pairKey(undone.textAId, undone.textBId)) };
    } catch (error) {
      console.error("Undo error:", error);
      toast({ title: "Fout bij ongedaan maken", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }, [allTexts, currentIndex, pairs, saving, reloadPairs, toast]);

  // Wacht je niet op een collega, dan geldt dat ook op de andere schermen en een volgende keer
  const continueAlone = useCallback(async () => {
    await db.assignments.update(Number(assignmentId), { together: false });
    await loadData();
  }, [assignmentId, loadData]);

  return {
    assignment,
    allTexts,
    pairs,
    currentIndex,
    loading,
    saving,
    totalJudgements,
    expectedTotal,
    guideline,
    raterCount,
    shareDone,
    continueAlone,
    help,
    notBackedUp,
    setNotBackedUp,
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
