// src/hooks/use-results-data.ts
// Encapsulates all data loading, BT calculation, rater analysis,
// anchor grading, and feedback aggregation for the Results page.

import { sheetKey } from '@/lib/class-picture';
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { db, Assignment, type Text, TextRemark } from "@/lib/db";
import type { Anchor, AssignmentMeta, GradeBand } from "@/lib/db";
import { saveAssignmentMeta } from "@/lib/assignment-meta";
import { calculateBradleyTerry } from "@/lib/bradley-terry";
import { bandGrading, gradeMeaning } from "@/lib/grade-band";
import { gradeLabels } from "@/lib/grade-label";
import { calculateAnchoredGrades, findAnchorConflict, findFlatAnchors } from "@/lib/anchor-grading";
import { getEffectiveJudgements, getOwnJudgements } from "@/lib/effective-judgements";
import { analyzeRaters, RaterAnalysis } from "@/lib/rater-analysis";
import { calculateSplitHalfReliability, SplitHalfResult } from "@/lib/split-half";
import { isConnected } from "@/lib/graph";
import { byGroup, FIVE_GROUPS, GROUPS, placeInGroups } from "@/lib/groups";
import { enoughForGrade, neededLabel } from "@/lib/enough-for-grade";
import { keepGrades } from "@/lib/keep-grades";
import { average, fiveGroups, groupsOnly, perTextOf, ratersPlanned } from "@/lib/per-text";
import { comparisonLabel, countRaters, getProgress, getReliabilityStatus, whatHelps } from "@/lib/reliability-status";
import { ExportData, StudentFeedback, exportToCSV, exportToXLSX, exportToPDF, exportFeedbackPDF, hasResult } from "@/lib/export";
import { BACKUP_TOAST, saveToFile } from "@/lib/backup";
import { currentName, raterIdFor } from "@/lib/rater-id";
import { knownNames } from "@/lib/known-names";
import { commentsOf, mayReadOf, ownRoundDone } from "@/lib/remarks";
import { isReceived } from "@/lib/shared-file";
import { mergeRemarks, saveRemark } from "@/lib/text-remarks";
import { byName, roundTo } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

export interface GradingConfig {
  base: number;
  scale: number;
  sigma: number;
  min: number;
  max: number;
  rounding: 0.1 | 0.5 | 1;
  band?: GradeBand; // zoals hij telt: afgerond
  chosenBand?: GradeBand; // zoals gekozen, zodat anders afronden hem niet verandert
}

/** id: een losse opmerking, zie Text.remarks */
export type Feedback = Map<number, { text: string; raterName?: string; raterId?: string; id?: string }[]>;

export interface ResultsDataState {
  assignment: Assignment | null;
  results: ExportData[];
  loading: boolean;
  connected: boolean | null;
  raterAnalysis: RaterAnalysis | null;
  splitHalf: SplitHalfResult | null;
  anchors: Anchor[];
  btResults: { textId: number; theta: number }[];
  gradingConfig: GradingConfig;
  feedbackData: Feedback;
}

export function useResultsData() {
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [texts, setTexts] = useState<Text[]>([]);
  const [outcome, setOutcome] = useState<ExportData[]>([]); // zonder opmerkingen
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [allPairsJudged, setAllPairsJudged] = useState(false);
  const [raterCount, setRaterCount] = useState(1);
  const [own, setOwn] = useState({ canContinue: true, shareDone: false, left: 0, judged: false, help: { text: "" } as ReturnType<typeof whatHelps> });
  const [raterAnalysis, setRaterAnalysis] = useState<RaterAnalysis | null>(null);
  const [splitHalf, setSplitHalf] = useState<SplitHalfResult | null>(null);
  const [anchors, setAnchors] = useState<Anchor[]>([]);
  const [btResults, setBtResults] = useState<{ textId: number; theta: number }[]>([]);
  const [gradingConfig, setGradingConfig] = useState<GradingConfig>({ base: 7, scale: 1.2, sigma: 1, min: 1, max: 10, rounding: 0.1 });
  const [judgedFeedback, setJudgedFeedback] = useState<Feedback>(new Map()); // getypt tijdens het vergelijken
  const [remarks, setRemarks] = useState<Map<number, TextRemark[]>>(new Map()); // en los daarvan
  const ownRater = raterIdFor(currentName(Number(assignmentId)));
  const [roundDone, setRoundDone] = useState(false);
  const mayRead = useMemo(() => mayReadOf(roundDone, ownRater, isReceived(Number(assignmentId))), [roundDone, ownRater, assignmentId]);
  const { feedbackData, othersHidden } = useMemo(() => {
    const feedbackData: Feedback = new Map();
    let othersHidden = false;
    for (const id of new Set([...judgedFeedback.keys(), ...remarks.keys()])) {
      const typed = (remarks.get(id) ?? []).filter(r => r.text.trim()).map(r => ({ text: r.text.trim(), raterName: r.raterName, raterId: r.raterId, id: r.id }));
      const all = [...judgedFeedback.get(id) ?? [], ...typed];
      const shown = all.filter(c => mayRead(c.raterId));
      if (shown.length < all.length) othersHidden = true;
      if (shown.length > 0) feedbackData.set(id, shown);
    }
    return { feedbackData, othersHidden };
  }, [judgedFeedback, remarks, mayRead]);
  const results = useMemo<ExportData[]>(() => outcome.map(r => ({ ...r, comments: feedbackData.get(r.textId!)?.map(c => c.text).join(' | ') })), [outcome, feedbackData]);

  // Meteen opslaan, want een pagina die sluit maakt wachtend werk niet af. Steeds één schrijfactie tegelijk: bij foto's is dat de hele rij.
  const unsaved = useRef(new Map<number, Map<string, TextRemark>>());
  const writing = useRef<Promise<void>>();
  const flushRemarks = useCallback(() => writing.current ??= (async () => {
    try {
      while (unsaved.current.size > 0) {
        const writes = [...unsaved.current].flatMap(([textId, list]) => [...list.values()].map(remark => ({ textId, remark })));
        unsaved.current.clear();
        for (const { textId, remark } of writes) await saveRemark(textId, remark);
      }
    } catch (error) {
      console.error("Save remark error:", error);
      toast({ title: "Opmerking niet opgeslagen", description: "Kopieer wat je typte en laad de pagina opnieuw.", variant: "destructive" });
    }
  })().finally(() => { writing.current = undefined; }), [toast]); // pas na de toekenning, ook als er niets te schrijven was

  // Een ander tabblad kan intussen iets hebben aangepast: niet op een oude versie verder typen
  const refreshRemarks = useCallback(async () => {
    try {
      const texts = await db.texts.where("assignmentId").equals(Number(assignmentId)).toArray();
      setRemarks(prev => new Map(texts.map(t => [t.id!, mergeRemarks(t.remarks, prev.get(t.id!))])));
    } catch (error) {
      console.error("Refresh remarks error:", error);
    }
  }, [assignmentId]);
  useEffect(() => {
    const refresh = () => void refreshRemarks();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refreshRemarks]);

  const typeRemark = (textId: number, id: string, text: string) => {
    const list = remarks.get(textId) ?? [];
    const old = list.find(r => r.id === id);
    const remark: TextRemark = {
      id, raterId: ownRater, raterName: currentName(Number(assignmentId)) || undefined, text,
      at: Math.max(Date.now(), (old?.at ?? 0) + 1), // ook als de klok van een ander apparaat voorliep
    };
    setRemarks(new Map(remarks).set(textId, mergeRemarks(list, [remark])));
    unsaved.current.set(textId, new Map(unsaved.current.get(textId)).set(id, remark));
    void flushRemarks();
  };
  // Zonder bekende naam, zoals na terugzetten in een nieuwe browser, is niet te zien wat van een ander is: dan is alles aan te passen,
  // behalve in een opdracht van een collega
  const editable = (r: TextRemark) => r.raterId === ownRater || (!isReceived(Number(assignmentId)) && [ownRater, r.raterId].includes("rater-anon"));
  const ownRemarks = (textId: number) => (remarks.get(textId) ?? []).filter(editable);

  const [names, setNames] = useState<Set<string>>(new Set());
  const [lessonPoint, setLessonPoint] = useState<{ text: string; edited?: boolean }>();

  const loadResults = useCallback(async () => {
    try {
      const id = parseInt(assignmentId!);
      await flushRemarks();
      await keepGrades(id);
      const assign = await db.assignments.get(id);

      if (!assign) {
        toast({ title: "Opdracht niet gevonden", variant: "destructive" });
        navigate("/");
        return;
      }
      setAssignment(assign);

      const texts = await db.texts.where("assignmentId").equals(id).toArray();
      setTexts(texts);
      const allJudgements = await db.judgements.where("assignmentId").equals(id).toArray();
      const judgements = getEffectiveJudgements(allJudgements);

      if (judgements.length === 0) {
        toast({ title: "Geen beoordelingen", description: "Begin met vergelijken om resultaten te zien" });
        navigate(`/compare/${id}`);
        return;
      }

      // Connectedness check
      const graphConnected = isConnected(texts, judgements);
      setConnected(graphConnected);
      // Klaar is pas klaar als elke beoordelaar elk paar deed; een eindoordeel geldt voor iedereen
      const votes = judgements.filter(j => !j.isFinal);
      const finals = judgements.length - votes.length;
      const openPairs = (texts.length * (texts.length - 1)) / 2 - finals;
      const raters = new Set(votes.map(j => j.raterId)).size;
      setAllPairsJudged(votes.length >= raters * openPairs);

      // Meta + grading config
      const meta = await db.assignmentMeta.get(id);
      const grading = {
        base: meta?.gradeBase ?? 7,
        scale: meta?.gradeScale ?? 1.2,
        min: meta?.gradeMin ?? 1,
        max: meta?.gradeMax ?? 10,
      };
      const rounding = meta?.gradeRounding ?? 0.1;
      const roundGrade = (g: number) => roundTo(g, rounding);
      const chosenBand = meta?.gradeBand;
      const band = chosenBand && { low: roundGrade(chosenBand.low), high: roundGrade(chosenBand.high) };
      const loadedAnchors = (meta?.anchors ?? []).filter(a => texts.some(t => t.id === a.textId)); // niet van een verwijderde leerling
      setAnchors(loadedAnchors);
      setLessonPoint(meta?.lessonPoint ? { text: meta.lessonPoint, edited: meta.lessonPointEdited } : undefined);
      setNames(knownNames(texts, assign.names));

      // BT fit
      const raterId = raterIdFor(currentName(id));
      const perText = perTextOf(assign, texts.length);
      const { counted, counts, open, expected, shareDone } = getProgress(texts, allJudgements, raterId, perText, ratersPlanned(assign, texts.length));
      // Een tekst die nog te weinig is vergeleken telt niet mee: die zou een cijfer uit het niets krijgen en dat van anderen verschuiven
      const { placed, left: leftForGrade } = enoughForGrade(texts, counted, perText);
      const placedIds = new Set(placed.map(t => t.id!));
      const between = judgements.filter(j => placedIds.has(j.textAId) && placedIds.has(j.textBId));
      let bt = calculateBradleyTerry(placed, between, 0.1, grading);

      // Rater analysis
      const ownAndFinal = [...getOwnJudgements(allJudgements), ...judgements.filter(j => j.isFinal)];
      const analysis = analyzeRaters(ownAndFinal, texts, new Map(calculateBradleyTerry(texts, judgements, 0.1).map(r => [r.textId, r.theta])));
      // In de oefening is "Voorbeeld" geen collega om je keuzes mee te vergelijken
      setRaterAnalysis(analysis.uniqueRaterCount > 1 && !assign.practice ? analysis : null);

      // PLAN-13: Split-half reliability
      setSplitHalf(calculateSplitHalfReliability(placed, between, 20, 0.1));

      // Count judgements + aggregate comments/feedback per text
      setRaterCount(countRaters(counted));
      setOwn({
        canContinue: open.length > 0,
        shareDone,
        left: expected - counted.length,
        judged: allJudgements.some(j => j.raterId === raterId && !j.isFinal),
        help: whatHelps(texts, allJudgements, raterId, isReceived(id), perText, assign.together),
      });
      const groupDone = getReliabilityStatus(counts, graphConnected, perText) === "reliable";
      const judgementCounts = new Map(texts.map((t, i) => [t.id!, counts[i]]));
      const feedbackMap: Feedback = new Map();

      // Opmerkingen blijven staan, ook als een eindoordeel de keuze zelf vervangt
      for (const j of ownAndFinal) {
        for (const [textId, comment] of commentsOf(j)) {
          if (comment.trim()) feedbackMap.set(textId, [...feedbackMap.get(textId) ?? [], { text: comment.trim(), raterName: j.raterName || undefined, raterId: j.raterId }]);
        }
      }

      setRoundDone(ownRoundDone(assign, texts, allJudgements, raterId, isReceived(id)));
      setJudgedFeedback(feedbackMap);
      setRemarks(new Map(texts.map(t => [t.id!, t.remarks ?? []])));

      // Store BT results + sigma for anchor recalculation
      const thetas = bt.map(r => r.theta);
      const meanTheta = thetas.reduce((a, b) => a + b, 0) / thetas.length;
      const variance = thetas.reduce((s, t) => s + (t - meanTheta) ** 2, 0) / Math.max(thetas.length, 1);
      const sigma = Math.sqrt(Math.max(variance, 1e-12));
      const anchorGradingCfg: GradingConfig = { ...grading, ...(band && bandGrading(thetas, sigma, band)), sigma, rounding, band, chosenBand };
      if (band) {
        const { base, scale, min, max } = anchorGradingCfg;
        bt = bt.map(r => ({ ...r, grade: Math.max(min, Math.min(max, roundTo(base + (scale / sigma) * r.theta, 0.1))) }));
      }
      setBtResults(bt.map(r => ({ textId: r.textId, theta: r.theta })));
      setGradingConfig(anchorGradingCfg);

      // Compute anchored grades
      const anchoredResults = calculateAnchoredGrades(
        bt.map(r => ({ textId: r.textId, theta: r.theta })),
        loadedAnchors,
        anchorGradingCfg,
      );
      const anchoredMap = new Map(anchoredResults?.map(r => [r.textId, r.anchoredGrade]) ?? []);

      // Het label hoort bij het cijfer dat telt: geijkt als er vaste cijfers zijn
      const shown = bt.map(r => roundGrade(anchoredMap.get(r.textId) ?? r.grade));
      const labels = gradeLabels(shown);

      // Eerste ronde: groepen in plaats van cijfers, op het scherm en in elke download
      const places = groupsOnly(assign, counts) ? placeInGroups(bt, fiveGroups(average(counts), bt.length) ? FIVE_GROUPS : GROUPS) : null;

      // Map to export format
      const exportData: ExportData[] = bt.map((r, i) => {
        const text = texts.find((t) => t.id === r.textId)!;
        const anchoredRaw = anchoredMap.get(r.textId);
        return {
          textId: r.textId,
          originalFilename: text.originalFilename,
          anonymizedName: text.anonymizedName,
          rank: r.rank,
          label: labels[i],
          grade: roundGrade(r.grade),
          anchoredGrade: anchoredRaw !== undefined ? roundGrade(anchoredRaw) : undefined,
          theta: r.theta,
          standardError: r.standardError,
          reliability: comparisonLabel(judgementCounts.get(r.textId) ?? 0, groupDone, perText),
          judgementCount: judgementCounts.get(text.id!) ?? 0,
          infit: r.infit,
          infitLabel: r.infitLabel,
          place: places?.[i],
        };
      });

      const waiting: ExportData[] = texts.flatMap((t, i) => placedIds.has(t.id!) ? [] : [{
        textId: t.id!, originalFilename: t.originalFilename, anonymizedName: t.anonymizedName,
        reliability: neededLabel(leftForGrade.get(t.id!)!, places ? 'groep' : 'cijfer'), judgementCount: counts[i],
      }]);
      setOutcome([...(places ? byGroup(exportData) : exportData), ...waiting]);

      // Persist scores
      await db.scores.where("assignmentId").equals(id).delete();
      for (const [i, r] of bt.entries()) {
        await db.scores.add({
          assignmentId: id,
          textId: r.textId,
          theta: r.theta,
          standardError: r.standardError,
          rank: r.rank,
          label: labels[i],
          grade: r.grade,
          reliability: comparisonLabel(judgementCounts.get(r.textId) ?? 0, groupDone, perText),
          calculatedAt: new Date(),
        });
      }

      setLoading(false);
    } catch (error) {
      console.error("Results error:", error);
      toast({ title: "Fout bij laden resultaten", variant: "destructive" });
    }
  }, [assignmentId, navigate, toast, flushRemarks]);

  useEffect(() => {
    void loadResults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId]);

  // --- Anchor management ---

  const saveAnchor = useCallback(async (textId: number, grade: number) => {
    if (!assignment?.id) return;
    const newAnchors = [...anchors.filter(a => a.textId !== textId), { textId, grade }];
    await saveAssignmentMeta(assignment.id, { anchors: newAnchors });
    setAnchors(newAnchors);
    // De uitleg staat boven de tabel, bij een lange lijst dus buiten beeld
    if (findAnchorConflict(results.filter(hasResult), newAnchors, gradingConfig.band)) {
      toast({ title: "Vaste cijfers gaan tegen de rangorde in", description: "Bij de resultaten lees je om welke teksten het gaat.", variant: "destructive" });
    } else if (findFlatAnchors(results.filter(hasResult), newAnchors, gradingConfig.band)) {
      toast({ title: "Iedereen krijgt hetzelfde geijkte cijfer", description: "Bij de resultaten lees je hoe dat komt.", variant: "destructive" });
    }
    loadResults();
  }, [assignment, anchors, results, gradingConfig, toast, loadResults]);

  const removeAnchor = useCallback(async (textId: number) => {
    if (!assignment?.id) return;
    const newAnchors = anchors.filter(a => a.textId !== textId);
    await db.assignmentMeta.update(assignment.id, { anchors: newAnchors });
    setAnchors(newAnchors);
    loadResults();
  }, [assignment, anchors, loadResults]);

  const clearAllAnchors = useCallback(async () => {
    if (!assignment?.id) return;
    await db.assignmentMeta.update(assignment.id, { anchors: [] });
    setAnchors([]);
    loadResults();
  }, [assignment, loadResults]);

  const saveGrading = useCallback(async (settings: Pick<AssignmentMeta, "gradeBand" | "gradeRounding">) => {
    if (!assignment?.id) return;
    const save = async () => {
      try {
        await saveAssignmentMeta(assignment.id!, settings);
        await loadResults();
      } catch (error) {
        console.error("Save grading error:", error);
        toast({ title: "Fout bij opslaan", variant: "destructive" });
      }
    };
    await (savingGrades.current = savingGrades.current.then(save)); // na elkaar, zodat de laatste keuze blijft staan
  }, [assignment, toast, loadResults]);

  const saveLessonPoint = useCallback(async (point?: { text: string; edited?: boolean }) => {
    if (!assignment?.id) return;
    try {
      await saveAssignmentMeta(assignment.id, { lessonPoint: point?.text, lessonPointEdited: point?.edited });
      setLessonPoint(point);
    } catch (error) {
      console.error("Save lesson point error:", error);
      toast({ title: "Fout bij opslaan", variant: "destructive" });
    }
  }, [assignment, toast]);

  // --- Export helpers ---

  // Wie een cijfer typt en meteen op downloaden klikt, slaat met die klik pas op: eerst dat afwachten, dan de nieuwste cijfers nemen
  const savingGrades = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef({ results, gradingConfig });
  latest.current = { results, gradingConfig };

  const handleExport = useCallback(async (format: "csv" | "xlsx" | "pdf") => {
    if (!assignment) return;
    await savingGrades.current;
    const { results, gradingConfig } = latest.current;
    try {
      if (format === "csv") {
        exportToCSV(results, assignment.title);
      } else if (format === "xlsx") {
        await exportToXLSX(results, assignment.title, perTextOf(assignment, results.length), gradeMeaning(gradingConfig));
      } else {
        await exportToPDF(results, assignment.title);
      }
      toast({ title: "Bestand staat bij je downloads" });
    } catch (error) {
      console.error("Export error:", error);
      toast({ title: "Bestand maken mislukt", description: "Controleer je internet, ververs de pagina en probeer het opnieuw.", variant: "destructive" });
    }
  }, [assignment, toast]);

  const handleExportDataset = useCallback(async () => {
    if (!assignment?.id) return;
    try {
      await savingGrades.current;
      await flushRemarks();
      await saveToFile(assignment.id);
      toast(BACKUP_TOAST);
    } catch (error) {
      console.error("Export dataset error:", error);
      toast({ title: "Bestand maken mislukt", variant: "destructive" });
    }
  }, [assignment, toast, flushRemarks]);

  const handleExportFeedback = useCallback(async (showGrades: boolean, omit: Set<string>) => {
    if (!assignment) return;
    // Op naam: ook de volgorde van de bladen mag de rangorde niet verraden
    const students: StudentFeedback[] = byName(results).map(r => ({
      anonymizedName: r.anonymizedName,
      originalFilename: r.originalFilename,
      grade: r.grade,
      anchoredGrade: r.anchoredGrade,
      comments: r.textId != null ? (feedbackData.get(r.textId) ?? []).filter(c => !omit.has(sheetKey(r.textId!, c.text))) : [],
    }));
    const hasMultipleRaters = (raterAnalysis?.uniqueRaterCount ?? 0) > 1;
    try {
      const success = await exportFeedbackPDF(students, assignment.title, hasMultipleRaters, showGrades && !results.some(r => r.place));
      if (success) {
        toast({ title: "Leerlingfeedback staat bij je downloads" });
      } else {
        toast({ title: "Er is nog geen feedback", description: "Typ opmerkingen tijdens het vergelijken. Die komen in dit bestand.", variant: "destructive" });
      }
    } catch (error) {
      console.error("Export feedback error:", error);
      toast({ title: "Bestand maken mislukt", description: "Controleer je internet, ververs de pagina en probeer het opnieuw.", variant: "destructive" });
    }
  }, [assignment, results, feedbackData, raterAnalysis, toast]);

  return {
    assignment,
    texts,
    results,
    loading,
    connected,
    allPairsJudged,
    own,
    raterCount,
    raterAnalysis,
    splitHalf,
    anchors,
    btResults,
    gradingConfig,
    feedbackData,
    mayRead,
    ownRater,
    othersHidden,
    ownRemarks,
    typeRemark,
    names,
    lessonPoint,
    saveLessonPoint,
    // Anchor management
    saveAnchor,
    removeAnchor,
    clearAllAnchors,
    saveGrading,
    // Exports
    handleExport,
    handleExportDataset,
    handleExportFeedback,
    // Reload
    loadResults,
  };
}
