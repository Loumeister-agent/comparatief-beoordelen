// src/pages/Compare.tsx
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, BarChart3, AlertTriangle, ChevronDown, ChevronRight, ChevronUp, Shuffle, ClipboardList, RotateCcw, Pencil, Send, CircleHelp, Moon, Sun, type LucideIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HeaderNav } from "@/components/HeaderNav";
import { useDarkMode } from "@/hooks/use-dark-mode";
import { Krul } from "@/components/Krul";
import { ChoiceButtons } from "@/components/compare/ChoiceButtons";
import { hasBody } from "@/components/compare/TextCard";
import { PhoneLine } from "@/components/compare/PhoneLine";
import { TextPair } from "@/components/compare/TextPair";
import { TextProgressCard } from "@/components/compare/TextProgressCard";
import { MyJudgementsDialog } from "@/components/compare/MyJudgementsDialog";
import { useCompareData, useRaterIdentification } from "@/hooks/use-compare-data";
import { useToast } from "@/hooks/use-toast";
import { PracticeNote } from "@/components/PracticeNote";
import { EXAMPLES } from "@/lib/practice";
import { BackupNote } from "@/components/BackupNote";
import { SendBackDialog } from "@/components/SendBackDialog";
import { BACKUP_TOAST, countNotBackedUp, saveToFile } from "@/lib/backup";
import { isReceived, SEND_BACK_TOAST } from "@/lib/shared-file";
import { knownNames } from "@/lib/known-names";
import { displayOrder, winnerForSide, type Side } from "@/lib/display-order";
import { comparisonCount, pairKey } from "@/lib/utils";
import { canReachGrades, GRADES_FROM, groupsOnly, outlook, perTextOf } from "@/lib/per-text";
import { MARK_MS } from "@/lib/constants";
import type { Judgement } from "@/lib/db";

/** Opmerkingen per tekst; oude oordelen hebben er één voor het hele paar */
const commentsOf = (j: Judgement): [number, string][] => {
  const shared = !j.commentA && !j.commentB ? j.comment : undefined;
  return [[j.textAId, j.commentA || shared || ""], [j.textBId, j.commentB || shared || ""]];
};

const REMARKS = "Je ziet opmerkingen terug bij de resultaten en in de leerlingfeedback. Ze tellen niet mee voor de uitslag.";

const Compare = () => {
  const navigate = useNavigate();
  const { isDark, toggleDark } = useDarkMode();
  const [helpOpen, setHelpOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const manualRef = useRef<HTMLButtonElement>(null);

  // Rater identification
  const { raterName, raterId, isAnonymous, raterNameInput, setRaterNameInput, showRaterPrompt: promptOpen, handleRaterNameSubmit, resetRaterPrompt, senderName, takenBySender } = useRaterIdentification(Number(useParams().assignmentId) || undefined);

  const { toast } = useToast();

  // Core data + logic
  const {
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
    handleJudgement: rawHandleJudgement,
    saveManualJudgement,
    undoLastJudgement,
  } = useCompareData(raterId, raterName);

  // Je collega moet kunnen zien van wie een teruggestuurd bestand is, ook als je eerder geen naam invulde
  const received = !!assignment && isReceived(assignment.id!);
  const showRaterPrompt = promptOpen || (received && isAnonymous && !loading && myJudgements.length === 0);

  const names = useMemo(() => knownNames(allTexts, assignment?.names), [allTexts, assignment]);

  // Local UI state for comments
  // Per tekst, zodat een opmerking bij haar tekst blijft als het paar wisselt
  const [comments, setComments] = useState<Record<string, string | undefined>>({});
  // Herzien heeft eigen velden, zodat wat je bij een ander paar al typte blijft staan; elke beoordelaar ook
  const commentKey = useCallback((textId: number | undefined, supersedes: number | undefined) => `${raterId}:${supersedes ?? ""}:${textId}`, [raterId]);
  const [isFinal, setIsFinal] = useState(false);

  const [sendBackOpen, setSendBackOpen] = useState(false);

  // Manual pair selection state
  const [manualOpen, setManualOpen] = useState(false);
  const [manualTextAId, setManualTextAId] = useState<string>("");
  const [manualTextBId, setManualTextBId] = useState<string>("");
  const [manualActive, setManualActive] = useState(false);

  // Revision state (PLAN-19)
  const [supersedesId, setSupersedesId] = useState<number | undefined>();
  const [resumePair, setResumePair] = useState<[string, string] | null>(null); // zelf gekozen paar waar je was toen je ging herzien
  // Start- en resultatenscherm linken met ?oordelen naar deze lijst als er niets meer te vergelijken is
  const [searchParams] = useSearchParams();
  const [myJudgementsOpen, setMyJudgementsOpen] = useState(searchParams.has("oordelen"));

  // Welk paar staat op het scherm: zelf gekozen of voorgesteld
  const manualTextA = manualActive ? allTexts.find(t => t.id === Number(manualTextAId)) : undefined;
  const manualTextB = manualActive ? allTexts.find(t => t.id === Number(manualTextBId)) : undefined;
  const isManualPair = !!manualTextA && !!manualTextB;
  const displayPair = isManualPair ? { textA: manualTextA, textB: manualTextB } : pairs[currentIndex];
  const nextOrder = displayPair && displayOrder(displayPair.textA, displayPair.textB, raterId);

  // Na een keuze blijft het beoordeelde paar nog even staan, met de krul erop
  const [marked, setMarked] = useState<{ order: NonNullable<typeof nextOrder>; side: Side; manual: boolean; supersedesId?: number } | null>(null);
  const order = marked?.order ?? nextOrder;
  const showManual = marked ? marked.manual : isManualPair;
  const revisingId = marked ? marked.supersedesId : supersedesId;
  const commentLeft = comments[commentKey(order?.left.id, revisingId)] ?? "";
  const commentRight = comments[commentKey(order?.right.id, revisingId)] ?? "";

  // Alleen de beoordeelde teksten; een opmerking bij een andere tekst blijft staan
  const leftId = order?.left.id;
  const rightId = order?.right.id;
  const clearJudgedComments = useCallback(() => {
    setComments(prev => ({ ...prev, [commentKey(leftId, revisingId)]: undefined, [commentKey(rightId, revisingId)]: undefined }));
  }, [leftId, rightId, revisingId, commentKey]);

  // Wrap handleJudgement to include local comment state
  const handleJudgement = useCallback(
    async (winner: "A" | "B" | "EQUAL") => {
      // Mislukt het opslaan, dan blijven de opmerkingen staan
      if (!await rawHandleJudgement(winner, commentLeft, commentRight, isFinal)) return false;
      clearJudgedComments();
      setIsFinal(false);
      return true;
    },
    [rawHandleJudgement, commentLeft, commentRight, isFinal, clearJudgedComments],
  );

  // Klaar met een zelf gekozen of herzien paar; na herzien terug naar het zelf gekozen paar van daarvoor
  const endManual = useCallback(() => {
    // Een leeg veld onthouden we niet: na annuleren geldt de bewaarde opmerking nog, dus die toont een volgende keer weer
    setComments(prev => Object.fromEntries(Object.entries(prev).filter(([, text]) => text)));
    setManualActive(!!resumePair);
    setManualTextAId(resumePair?.[0] ?? "");
    setManualTextBId(resumePair?.[1] ?? "");
    setSupersedesId(undefined);
    setResumePair(null);
  }, [resumePair]);

  // Een andere beoordelaar herziet niet jouw oordeel
  useEffect(() => {
    setManualActive(false);
    setManualTextAId("");
    setManualTextBId("");
    setSupersedesId(undefined);
    setResumePair(null);
  }, [raterId]);

  // Handle manual pair judgement
  const handleManualJudgement = useCallback(
    async (winner: "A" | "B" | "EQUAL") => {
      const aId = Number(manualTextAId);
      const bId = Number(manualTextBId);
      if (!aId || !bId || aId === bId) return false;

      // Opmerkingen staan op het scherm links en rechts
      const textA = allTexts.find(t => t.id === aId);
      const textB = allTexts.find(t => t.id === bId);
      if (!textA || !textB) return false;

      const { leftIsA } = displayOrder(textA, textB, raterId);

      const commentA = leftIsA ? commentLeft.trim() : commentRight.trim();
      const commentB = leftIsA ? commentRight.trim() : commentLeft.trim();

      if (!await saveManualJudgement(aId, bId, winner, commentA, commentB, isFinal, supersedesId)) return false;
      clearJudgedComments();
      setIsFinal(false);
      endManual();
      return true;
    },
    [manualTextAId, manualTextBId, allTexts, commentLeft, commentRight, isFinal, saveManualJudgement, supersedesId, clearJudgedComments, endManual, raterId],
  );

  const choose = useCallback(async (side: Side) => {
    if (!order || marked || saving) return;
    setMarked({ order, side, manual: isManualPair, supersedesId });
    const saved = await (isManualPair ? handleManualJudgement : handleJudgement)(winnerForSide(side, order.leftIsA));
    if (saved) setTimeout(() => setMarked(null), MARK_MS);
    else setMarked(null);
  }, [order, marked, saving, isManualPair, supersedesId, handleManualJudgement, handleJudgement]);

  const revise = (j: Judgement) => {
    setComments(prev => ({
      ...prev,
      ...Object.fromEntries(commentsOf(j).map(([id, text]) => [commentKey(id, j.id), prev[commentKey(id, j.id)] ?? text])),
    }));
    if (isManualPair && !supersedesId) setResumePair([manualTextAId, manualTextBId]);
    setManualTextAId(String(j.textAId));
    setManualTextBId(String(j.textBId));
    setSupersedesId(j.id);
    setManualActive(true);
    setManualOpen(false);
  };

  const undoLast = async (judgementId: number) => {
    const result = await undoLastJudgement(judgementId);
    if (!result) return;
    const { undone, earlier } = result;
    setMarked(null);
    // Typte je intussen al iets nieuws bij dezelfde tekst, dan blijft dat er onder staan
    setComments(prev => ({
      ...prev,
      ...Object.fromEntries(commentsOf(undone).map(([id, text]) => {
        const key = commentKey(id, earlier?.id);
        return [key, [...new Set([text, prev[key]])].filter(Boolean).join("\n")];
      })),
    }));
    if (earlier) revise(earlier);
  };

  // Een nieuw paar begint bovenaan, ook als je het vorige tot het eind las
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [leftId, rightId]);

  // ─── Rater prompt ───
  if (showRaterPrompt) {
    const name = raterNameInput.trim();
    const nameOptional = !!assignment && !received && (!raterName || isAnonymous);
    const nameMissing = received && isAnonymous && name.toLowerCase() === 'docent';
    const nameTaken = !!name && takenBySender(name);

    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardContent className="p-6 sm:p-9">
            <form
              className="space-y-5"
              onSubmit={(e) => { e.preventDefault(); if (((name && !nameMissing) || nameOptional) && !nameTaken) void handleRaterNameSubmit(name); }}
            >
              <div>
                {assignment && <p className="font-medium text-muted-foreground mb-2">{assignment.title}</p>}
                <h1 className="text-3xl font-extrabold mb-2">
                  <label htmlFor="rater-name">Wat is je naam?</label>
                </h1>
                <p id="rater-name-help" className="text-sm text-muted-foreground">
                  {nameOptional
                    ? "Werk je alleen? Dan kun je dit leeg laten. Werk je samen met collega's, vul dan je naam in. Dan zie je later wie wat koos."
                    : "Werk je samen met collega's? Dan zie je later wie wat koos."}
                  {isAnonymous && " Wat je eerder zonder naam koos, hoort dan ook bij deze naam."}
                </p>
              </div>
              <Input
                id="rater-name"
                aria-describedby="rater-name-help"
                value={raterNameInput}
                onChange={(e) => setRaterNameInput(e.target.value)}
                placeholder="Bijv. Jan"
                autoFocus
              />
              {senderName && (
                <p className="text-sm font-medium" role="status">
                  Je collega werkt onder de naam {senderName}. Kies een andere naam, bijvoorbeeld met je achternaam erbij.
                </p>
              )}
              <Button type="submit" disabled={(!name && !nameOptional) || nameMissing || nameTaken} className="w-full" size="lg">
                Start met vergelijken
              </Button>
              <p className="text-xs text-muted-foreground">
                Je naam blijft op dit apparaat. Hij gaat alleen mee in links en bestanden die je zelf deelt.
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ─── Loading ───
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Laden...</p>
      </div>
    );
  }

  // ─── Manual pair selector (shared component) ───
  const sortedTexts = [...allTexts].sort((a, b) => a.anonymizedName.localeCompare(b.anonymizedName));
  const manualPairSettled = settledPairs.has(pairKey(Number(manualTextAId), Number(manualTextBId)));
  const manualPairValid = manualTextAId && manualTextBId && manualTextAId !== manualTextBId && !manualPairSettled;

  const manualPairSelector = allTexts.length >= 2 && (
    <Card>
      <CardContent className="p-4">
        <button
          ref={manualRef}
          aria-expanded={manualOpen}
          onClick={() => setManualOpen(!manualOpen)}
          className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground w-full"
        >
          {manualOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          <Shuffle className="w-4 h-4" />
          Kies zelf een paar
        </button>
        {manualOpen && (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-muted-foreground">
              Kies twee teksten om handmatig te vergelijken. Het oordeel telt gewoon mee voor de ranglijst.
            </p>
            <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-end">
              <div className="flex-1 w-full">
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Tekst A</label>
                <Select value={manualTextAId} onValueChange={setManualTextAId}>
                  <SelectTrigger aria-label="Tekst A">
                    <SelectValue placeholder="Kies een tekst..." />
                  </SelectTrigger>
                  <SelectContent>
                    {sortedTexts.map(t => (
                      <SelectItem key={t.id} value={String(t.id!)} disabled={String(t.id!) === manualTextBId}>
                        {t.anonymizedName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 w-full">
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Tekst B</label>
                <Select value={manualTextBId} onValueChange={setManualTextBId}>
                  <SelectTrigger aria-label="Tekst B">
                    <SelectValue placeholder="Kies een tekst..." />
                  </SelectTrigger>
                  <SelectContent>
                    {sortedTexts.map(t => (
                      <SelectItem key={t.id} value={String(t.id!)} disabled={String(t.id!) === manualTextAId}>
                        {t.anonymizedName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={() => {
                  // Al eerder beoordeeld: dan is dit herzien, met de opmerkingen van toen
                  const earlier = myJudgements.find(j => pairKey(j.textAId, j.textBId) === pairKey(Number(manualTextAId), Number(manualTextBId)));
                  if (earlier) revise(earlier);
                  else setManualActive(true);
                }}
                disabled={!manualPairValid}
                className="shrink-0"
              >
                Vergelijk
              </Button>
            </div>
            {manualPairSettled && (
              <p className="text-sm" role="status">
                {assignment?.practice ? "Dit paar is al ingevuld als voorbeeld." : 'Over deze teksten is al een eindoordeel gegeven. Dat wijzig je bij de resultaten, onder "Meningsverschillen".'}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );

  // Een ontvangen opdracht gaat als bestand terug naar de collega; dat is meteen de back-up
  const saveFile = async (sendBack: boolean) => {
    try {
      await saveToFile(assignment!.id!, { settings: !sendBack });
      setNotBackedUp(await countNotBackedUp(assignment!.id!));
      toast(sendBack ? SEND_BACK_TOAST : BACKUP_TOAST);
    } catch (error) {
      console.error("Save file error:", error);
      toast({ title: "Bestand maken mislukt", variant: "destructive" });
    }
  };
  const sendBackDialog = <SendBackDialog assignmentId={sendBackOpen ? assignment!.id! : null} onClose={() => setSendBackOpen(false)} onFile={() => saveFile(true)} />;
  const sendBackButton = received && myJudgements.length > 0 && (
    <Button variant="outline" onClick={() => setSendBackOpen(true)} title="Stuur je oordelen naar je collega">
      <Send className="w-4 h-4" />
      <span className="sr-only sm:not-sr-only">Stuur terug</span>
    </Button>
  );

  // In de regel onder de vraag en niet als melding: die zou na elke keuze over de tekst liggen (PLAN-19)
  const undo = lastJudgementId && (
    <span key={lastJudgementId} className="animate-in fade-in-0 duration-200">
      <span className={order ? "max-sm:sr-only" : undefined}>Oordeel opgeslagen.</span>{" "}
      <button
        type="button"
        disabled={saving}
        onClick={() => void undoLast(lastJudgementId)}
        className="rounded-md px-1 font-medium text-foreground underline underline-offset-4 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Ongedaan maken
      </button>
    </span>
  );

  // Menu op een telefoon. Na een keuze klapt het dicht; de focus gaat naar "Meer", want de gekozen knop verdwijnt.
  const moreItem = (Icon: LucideIcon, label: string, action: () => void) => (
    <Button
      variant="ghost"
      className="max-w-full px-2"
      onClick={() => { moreRef.current?.focus(); setMoreOpen(false); action(); }}
    >
      <Icon className="w-4 h-4" />
      <span className="truncate">{label}</span>
    </Button>
  );

  const progress = expectedTotal > 0 ? Math.min((totalJudgements / expectedTotal) * 100, 100) : 0;
  const header = (
    <div>
      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-1 sm:py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 max-sm:flex-nowrap">
          <div className="flex flex-1 items-center gap-2 min-w-0 sm:min-w-36">
            <Button variant="ghost" size="icon" onClick={() => navigate("/")} aria-label="Terug naar overzicht" title="Terug naar overzicht">
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold leading-tight line-clamp-1 sm:line-clamp-2 [overflow-wrap:anywhere]">{assignment?.title}</h1>
              <p className="text-sm text-muted-foreground flex items-center flex-wrap gap-x-1">
                {comparisonCount(totalJudgements, expectedTotal)}
                {raterName && (
                  <span className="inline-flex items-center gap-1 max-sm:hidden">
                    • {raterName}
                    <button
                      onClick={resetRaterPrompt}
                      className="p-1 text-muted-foreground hover:text-foreground"
                      title="Naam wijzigen"
                      aria-label="Naam wijzigen"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </p>
            </div>
          </div>
          {/* Op een telefoon één knop, zodat de kop één regel blijft */}
          <Button ref={moreRef} variant="outline" className="sm:hidden px-3" onClick={() => setMoreOpen(!moreOpen)} aria-expanded={moreOpen}>
            Meer
            {moreOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </Button>
          <div className="hidden sm:flex items-center gap-2 flex-shrink-0 ml-auto">
            {myJudgements.length > 0 && (
              <Button variant="outline" onClick={() => setMyJudgementsOpen(true)}>
                <ClipboardList className="w-4 h-4" />
                <span className="hidden sm:inline">Mijn oordelen</span>
                <span>({myJudgements.length})</span>
              </Button>
            )}
            {sendBackButton}
            {totalJudgements > 0 && (
              <Button variant={reliabilityAdvice?.isReliable ? "default" : "outline"} onClick={() => navigate(`/results/${assignment?.id}`)}>
                <BarChart3 className="w-4 h-4" />
                <span className="sr-only sm:not-sr-only">Resultaten</span>
              </Button>
            )}
            <HeaderNav />
          </div>
        </div>
        {moreOpen && (
          <div className="sm:hidden flex flex-wrap border-t mt-1 pt-1">
            {totalJudgements > 0 && moreItem(BarChart3, "Resultaten", () => navigate(`/results/${assignment?.id}`))}
            {myJudgements.length > 0 && moreItem(ClipboardList, `Mijn oordelen (${myJudgements.length})`, () => setMyJudgementsOpen(true))}
            {received && myJudgements.length > 0 && moreItem(Send, "Stuur terug", () => setSendBackOpen(true))}
            {order && !showManual && moreItem(Shuffle, "Kies zelf een paar", () => { setManualOpen(true); requestAnimationFrame(() => manualRef.current?.focus()); })}
            {moreItem(CircleHelp, "Uitleg", () => setHelpOpen(true))}
            {moreItem(Pencil, raterName ? `Naam wijzigen (${raterName})` : "Naam wijzigen", resetRaterPrompt)}
            {moreItem(isDark ? Sun : Moon, isDark ? "Lichte weergave" : "Donkere weergave", toggleDark)}
          </div>
        )}
      </div>
      <Progress value={progress} className="h-1 rounded-none bg-foreground/15" aria-label="Voortgang" />
      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent aria-describedby={undefined} onCloseAutoFocus={() => moreRef.current?.focus()} className="max-h-[90svh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Zo vergelijk je</DialogTitle>
          </DialogHeader>
          <ul className="list-disc space-y-2 pl-5">
            <li>Lees beide teksten. Schuif opzij voor de andere tekst.</li>
            <li>Kies de betere, ook als het verschil klein is.</li>
            <li>Onder elke tekst kun je een opmerking typen. {REMARKS}</li>
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );

  const perText = perTextOf(assignment ?? undefined, allTexts.length);
  // Net als het resultatenscherm op het echte gemiddelde: met een collega erbij kan dat hoger zijn dan het gekozen aantal
  const counts = textProgress.map(t => t.comparisons);
  const firstRound = groupsOnly(assignment ?? undefined, counts);
  const expected = outlook(firstRound ? perText : Math.max(GRADES_FROM, counts.reduce((a, b) => a + b, 0) / Math.max(1, counts.length)));

  // ─── Klaar: geen paren meer voor deze beoordelaar ───
  if (!order) {
    return (
      <div className="min-h-screen">
        {header}
        <div className="max-w-3xl mx-auto px-4 sm:px-8 py-8 sm:py-14">
          <Card>
            <CardContent className="p-6 sm:p-10 space-y-5">
              {(received || shareDone || reliabilityAdvice?.isReliable) && <Krul draw className="float-right ml-4 h-28 sm:h-40" />}
              <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight text-balance">
                {reliabilityAdvice?.isReliable ? firstRound ? "Klaar: de eerste ronde zit erop" : "Klaar met vergelijken" : shareDone ? "Klaar: jouw deel zit erop" : "Klaar: er zijn geen paren meer voor jou"}
              </h2>
              <p className="text-muted-foreground">
                {received
                  ? "Stuur nu je oordelen terug naar je collega."
                  : reliabilityAdvice?.isReliable
                    ? `De teksten zijn gemiddeld ${perText} keer of vaker vergeleken. Je krijgt: ${expected.result.charAt(0).toLowerCase()}${expected.result.slice(1)}${firstRound && !canReachGrades(allTexts.length, raterCount) ? ` Met ${allTexts.length} teksten krijg je cijfers alleen als er een collega bij komt.` : ""}`
                    : `${shareDone ? "Bij samen beoordelen doet ieder een deel." : "Er is nog niet genoeg vergeleken."} ${help.text}${help.button ? ` Klik daarvoor op het startscherm op "${help.button}".` : ""}`}
              </p>
              {!received && !reliabilityAdvice?.isReliable && <p className="text-sm text-muted-foreground">{guideline}</p>}
              {assignment?.practice && <p>Zo eindigt een ronde ook met je eigen teksten. Bekijk nu de uitslag van de oefening.</p>}
              <div className="flex flex-wrap gap-2">
                {received && (
                  <Button onClick={() => setSendBackOpen(true)}>
                    <Send className="w-4 h-4" />
                    Stuur terug
                  </Button>
                )}
                <Button variant={received ? "outline" : "default"} onClick={() => navigate(`/results/${assignment?.id}`)}>Bekijk resultaten</Button>
                {shareDone && <Button variant="ghost" onClick={() => void continueAlone()}>Toch alleen verder</Button>}
              </div>
              {!received && !assignment?.practice && <BackupNote count={notBackedUp} onSave={() => saveFile(false)} />}
              {undo && <p className="text-sm text-muted-foreground">{undo}</p>}
            </CardContent>
          </Card>
        </div>

        {sendBackDialog}

        {/* My Judgements dialog (PLAN-19) */}
        <MyJudgementsDialog
          open={myJudgementsOpen}
          onOpenChange={setMyJudgementsOpen}
          judgements={myJudgements}
          allTexts={allTexts}
          settledPairs={settledPairs}
          onRevise={revise}
        />
      </div>
    );
  }

  // ─── Main comparison UI ───
  const { left: leftText, right: rightText } = order;
  const width = leftText.pages || rightText.pages ? "max-w-[100rem]" : "max-w-6xl";
  const practiceText = `${EXAMPLES} keuzes zijn al ingevuld als voorbeeld. Jij maakt er nog ${expectedTotal - totalJudgements}. Lees beide teksten en kies welke volgens jou beter is. Er is geen goed of fout antwoord: soms heeft de ene tekst betere argumenten en de andere minder fouten.`;
  const tieText = `Je kiest vaak "Gelijkwaardig" (${Math.round(tieRate * 100)}%). Probeer vaker een keuze te maken, ook als het verschil klein is. Dat maakt de resultaten nauwkeuriger.`;

  return (
    <div className="min-h-screen">
      {/* Telefoon: precies één scherm, waarin de bladen alle ruimte krijgen die overblijft */}
      <div className="max-sm:flex max-sm:min-h-[100svh] max-sm:flex-col">
      {header}

      {/* Comparison Area */}
      <div className={`${width} mx-auto w-full px-3 pt-1 sm:px-6 sm:pt-5 max-sm:flex max-sm:flex-1 max-sm:flex-col`}>
        {assignment?.practice && !showManual && (
          <>
            <PhoneLine><strong>Oefening met verzonnen teksten.</strong> {practiceText}</PhoneLine>
            <div className="mb-4 max-w-3xl mx-auto max-sm:hidden">
              <PracticeNote title="Oefening met verzonnen teksten"><p>{practiceText}</p></PracticeNote>
            </div>
          </>
        )}

        {/* Reliability advice */}
        {reliabilityAdvice?.isReliable && (
          <Alert className={showManual ? "mb-4 max-sm:hidden" : "mb-4"}>
            <Krul className="!top-2.5 h-8" />
            <AlertDescription className="ml-2">
              <strong>Klaar met vergelijken.</strong> Je kunt stoppen en de resultaten bekijken.
            </AlertDescription>
          </Alert>
        )}

        {/* Tie rate nudge (PLAN-9) */}
        {tieRate > 0.4 && (
          <>
            {!showManual && <PhoneLine><strong>Tip:</strong> {tieText}</PhoneLine>}
            <Alert className="mb-4 max-sm:hidden">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="ml-2">
                <div className="text-sm"><strong>Tip:</strong> {tieText}</div>
              </AlertDescription>
            </Alert>
          </>
        )}

        {/* Manual pair / revision indicator */}
        {showManual && (
          <Alert className="mb-4 max-sm:mb-2 max-sm:py-2">
            {revisingId ? <RotateCcw className="h-4 w-4" /> : <Shuffle className="h-4 w-4" />}
            <AlertDescription className="ml-2 flex items-center justify-between">
              <span className="text-sm">
                {revisingId
                  ? <>Je <strong>herziet</strong> een eerder oordeel. Het nieuwe oordeel vervangt het oude.</>
                  : <>Je vergelijkt nu een <strong>zelf gekozen paar</strong>. Het oordeel telt gewoon mee.</>}
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={saving || !!marked}
                onClick={endManual}
              >
                Annuleren
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* Leerdoel: leidraad voor beoordelaars */}
        {assignment?.leerdoel && (
          <>
            <PhoneLine><span className="font-medium">Leerdoel: </span>{assignment.leerdoel}</PhoneLine>
            <div className="mb-4 text-center max-w-prose mx-auto max-sm:hidden">
              <span className="font-medium">Leerdoel: </span>
              {assignment.leerdoel}
            </div>
          </>
        )}

        {/* Keuze: blijft in beeld tijdens het lezen; op een telefoon onderaan, waar je duim zit */}
        <div className="max-sm:contents sm:sticky sm:top-0 z-10 bg-desk sm:pb-4 pt-1 text-center">
          <div className="max-sm:mb-1 max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:justify-between max-sm:gap-x-3">
          <h2 className="text-base sm:text-2xl font-extrabold leading-tight max-sm:leading-7">Welke tekst is beter?</h2>
          <p className="text-sm text-muted-foreground leading-7 sm:mb-2" aria-live="polite">
            {/* Bij een zelf gekozen of herzien paar zou ongedaan maken op een ander paar slaan */}
            {(marked || !showManual) && undo || (
              <>
                <span className="max-sm:hidden">Lees beide teksten en kies de betere, ook als het verschil klein is.</span>
                {/* Eenmalig; daarna via Meer, Uitleg */}
                <span className="sm:hidden">{myJudgements.length > 0 ? "" : hasBody(leftText) || hasBody(rightText) ? "Schuif opzij voor de andere tekst." : "Kies ook als het verschil klein is."}</span>
              </>
            )}
          </p>
          </div>
          {/* Onder de bladen, en in beeld als het geheel hoger wordt dan het scherm */}
          <div className="max-sm:order-last max-sm:mt-auto max-sm:sticky max-sm:bottom-0 max-sm:z-20 max-sm:-mx-3 max-sm:bg-desk max-sm:px-3 max-sm:pt-1 max-sm:pb-3">
            <ChoiceButtons left={leftText} right={rightText} onChoose={choose} disabled={saving || !!marked} />
          </div>
        </div>

        {/* Teksten, met de opmerking onder de tekst waar hij bij hoort */}
        <TextPair
          left={leftText}
          right={rightText}
          chosen={marked?.side}
          leaving
          names={names}
          className="max-sm:flex-1"
          footer={(text) => (
            <div className="mt-6 border-t pt-4">
              <label htmlFor={`comment-${text.id}`} className="text-sm font-medium">
                Opmerking bij {text.anonymizedName} <span className="font-normal text-muted-foreground">(optioneel)</span>
              </label>
              <Textarea
                id={`comment-${text.id}`}
                value={comments[commentKey(text.id, revisingId)] ?? ""}
                onChange={(e) => setComments(prev => ({ ...prev, [commentKey(text.id, revisingId)]: e.target.value }))}
                readOnly={!!marked}
                placeholder="Bijv. 'goede opbouw' of 'veel spelfouten'"
                rows={2}
                className="mt-2 min-h-0"
              />
            </div>
          )}
        />
      </div>
      </div>

      <div className={`${width} mx-auto px-3 pb-6 sm:px-6 sm:pb-5`}>
        <p className="mt-3 text-sm text-muted-foreground text-center max-sm:hidden">{REMARKS}</p>

        {!showManual && (
          <div className="mt-4 sm:mt-8 space-y-4">
            <p className="text-sm text-muted-foreground">{guideline}</p>
            <TextProgressCard items={textProgress} />
            {manualPairSelector}
          </div>
        )}
      </div>

      {sendBackDialog}

      {/* My Judgements dialog (PLAN-19) */}
      <MyJudgementsDialog
        open={myJudgementsOpen}
        onOpenChange={setMyJudgementsOpen}
        judgements={myJudgements}
        allTexts={allTexts}
        settledPairs={settledPairs}
        onRevise={revise}
      />
    </div>
  );
};

export default Compare;
