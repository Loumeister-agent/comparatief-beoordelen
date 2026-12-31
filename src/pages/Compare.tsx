// src/pages/Compare.tsx
import { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Info, AlertTriangle, ChevronDown, ChevronRight, Shuffle, ClipboardList, RotateCcw, Pencil, Send } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ToastAction } from "@/components/ui/toast";
import { HeaderNav } from "@/components/HeaderNav";
import { TextCard } from "@/components/compare/TextCard";
import { TextProgressCard } from "@/components/compare/TextProgressCard";
import { MyJudgementsDialog } from "@/components/compare/MyJudgementsDialog";
import { useCompareData, useRaterIdentification } from "@/hooks/use-compare-data";
import { useToast } from "@/hooks/use-toast";
import { exportDataset } from "@/lib/exportImport";
import { isReceived, SEND_BACK_TOAST } from "@/lib/shared-file";
import { displayOrder, winnerForSide, type Side } from "@/lib/display-order";

const Compare = () => {
  const navigate = useNavigate();

  // Rater identification
  const { raterName, raterId, isAnonymous, raterNameInput, setRaterNameInput, showRaterPrompt: promptOpen, handleRaterNameSubmit, resetRaterPrompt } = useRaterIdentification();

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
    reliabilityAdvice,
    tieRate,
    textProgress,
    myJudgements,
    lastJudgementId,
    handleJudgement: rawHandleJudgement,
    saveManualJudgement,
    undoLastJudgement,
    loadData,
  } = useCompareData(raterId, raterName);

  // Je collega moet kunnen zien van wie een teruggestuurd bestand is, ook als je eerder geen naam invulde
  const received = !!assignment && isReceived(assignment.id!);
  const showRaterPrompt = promptOpen || (received && isAnonymous && !loading && myJudgements.length === 0);

  // Local UI state for comments
  // Per tekst, zodat een opmerking bij haar tekst blijft als het paar wisselt
  const [comments, setComments] = useState<Record<number, string>>({});
  const [isFinal, setIsFinal] = useState(false);

  // Manual pair selection state
  const [manualOpen, setManualOpen] = useState(false);
  const [manualTextAId, setManualTextAId] = useState<string>("");
  const [manualTextBId, setManualTextBId] = useState<string>("");
  const [manualActive, setManualActive] = useState(false);

  // Revision state (PLAN-19)
  const [supersedesId, setSupersedesId] = useState<number | undefined>();
  const [myJudgementsOpen, setMyJudgementsOpen] = useState(false);

  // Welk paar staat op het scherm: zelf gekozen of voorgesteld
  const manualTextA = manualActive ? allTexts.find(t => t.id === Number(manualTextAId)) : undefined;
  const manualTextB = manualActive ? allTexts.find(t => t.id === Number(manualTextBId)) : undefined;
  const isManualPair = !!manualTextA && !!manualTextB;
  const displayPair = isManualPair ? { textA: manualTextA, textB: manualTextB } : pairs[currentIndex];
  const order = displayPair && displayOrder(displayPair.textA, displayPair.textB, raterId);
  const leftIsA = order?.leftIsA;
  const commentLeft = comments[order?.left.id ?? -1] ?? "";
  const commentRight = comments[order?.right.id ?? -1] ?? "";

  // Undo timer ref
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Show undo toast after judgement (PLAN-19)
  const showUndoToast = useCallback((judgementId: number) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const { dismiss } = toast({
      title: "Oordeel opgeslagen",
      action: (
        <ToastAction altText="Ongedaan maken" className="hover:bg-accent" onClick={() => {
          if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
          void undoLastJudgement(judgementId);
        }}>
          Ongedaan maken
        </ToastAction>
      ),
      duration: 5000,
    });
    undoTimerRef.current = setTimeout(() => { dismiss(); undoTimerRef.current = null; }, 5000);
  }, [toast, undoLastJudgement]);

  // Alleen de beoordeelde teksten; een opmerking bij een andere tekst blijft staan
  const leftId = order?.left.id;
  const rightId = order?.right.id;
  const clearJudgedComments = useCallback(() => {
    setComments(prev => ({ ...prev, [leftId!]: "", [rightId!]: "" }));
  }, [leftId, rightId]);

  // Wrap handleJudgement to include local comment state
  const handleJudgement = useCallback(
    async (winner: "A" | "B" | "EQUAL") => {
      // Mislukt het opslaan, dan blijven de opmerkingen staan
      if (!await rawHandleJudgement(winner, commentLeft, commentRight, isFinal)) return;
      clearJudgedComments();
      setIsFinal(false);
    },
    [rawHandleJudgement, commentLeft, commentRight, isFinal, clearJudgedComments],
  );

  // Show undo toast when a new judgement is saved
  useEffect(() => {
    if (lastJudgementId) showUndoToast(lastJudgementId);
  }, [lastJudgementId, showUndoToast]);

  // Handle manual pair judgement
  const handleManualJudgement = useCallback(
    async (winner: "A" | "B" | "EQUAL") => {
      const aId = Number(manualTextAId);
      const bId = Number(manualTextBId);
      if (!aId || !bId || aId === bId) return;

      // Opmerkingen staan op het scherm links en rechts
      const textA = allTexts.find(t => t.id === aId);
      const textB = allTexts.find(t => t.id === bId);
      if (!textA || !textB) return;

      const { leftIsA } = displayOrder(textA, textB, raterId);

      const commentA = leftIsA ? commentLeft.trim() : commentRight.trim();
      const commentB = leftIsA ? commentRight.trim() : commentLeft.trim();

      if (!await saveManualJudgement(aId, bId, winner, commentA, commentB, isFinal, supersedesId)) return;
      clearJudgedComments();
      setIsFinal(false);
      setManualActive(false);
      setManualTextAId("");
      setManualTextBId("");
      setSupersedesId(undefined);
    },
    [manualTextAId, manualTextBId, allTexts, commentLeft, commentRight, isFinal, saveManualJudgement, supersedesId, clearJudgedComments, raterId],
  );

  const choose = useCallback((side: Side) => {
    if (leftIsA === undefined) return;
    void (isManualPair ? handleManualJudgement : handleJudgement)(winnerForSide(side, leftIsA));
  }, [leftIsA, isManualPair, handleManualJudgement, handleJudgement]);

  // Een nieuw paar begint bovenaan, ook als je het vorige tot het eind las
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [displayPair?.textA.id, displayPair?.textB.id]);

  // Sneltoetsen
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (showRaterPrompt || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target?.closest?.("input, textarea, select, [role=dialog], [role=combobox], [role=listbox]")) return;

      const key = e.key.toLowerCase();
      if (key === "a") choose("left");
      else if (key === "b") choose("right");
      else if (key === "t" || key === "e") choose("equal");
    };

    window.addEventListener("keydown", handleKeyPress);
    return () => window.removeEventListener("keydown", handleKeyPress);
  }, [choose, showRaterPrompt]);

  // ─── Rater prompt ───
  if (showRaterPrompt) {
    const name = raterNameInput.trim();
    const nameOptional = !!assignment && !received && !raterName;
    const nameMissing = received && isAnonymous && name === 'Docent';

    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="shadow-lg max-w-md w-full">
          <CardContent className="p-6">
            <form
              className="space-y-5"
              onSubmit={(e) => { e.preventDefault(); if ((name && !nameMissing) || nameOptional) handleRaterNameSubmit(name); }}
            >
              <div>
                {assignment && <p className="text-sm font-medium text-primary mb-2">{assignment.title}</p>}
                <h1 className="text-2xl font-bold mb-1">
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
              <Button type="submit" disabled={(!name && !nameOptional) || nameMissing} className="w-full" size="lg">
                Start met vergelijken
              </Button>
              <p className="text-xs text-muted-foreground">
                Je naam blijft op dit apparaat. Hij gaat alleen mee in bestanden die je zelf deelt.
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
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground">Laden...</p>
      </div>
    );
  }

  // ─── Manual pair selector (shared component) ───
  const sortedTexts = [...allTexts].sort((a, b) => a.anonymizedName.localeCompare(b.anonymizedName));
  const manualPairValid = manualTextAId && manualTextBId && manualTextAId !== manualTextBId;

  const manualPairSelector = allTexts.length >= 2 && (
    <Card>
      <CardContent className="p-4">
        <button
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
                  <SelectTrigger>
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
                  <SelectTrigger>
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
                onClick={() => setManualActive(true)}
                disabled={!manualPairValid}
                className="shrink-0"
              >
                Vergelijk
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );

  const handleSendBack = async () => {
    try {
      await exportDataset(assignment!.id!, { settings: false });
      toast(SEND_BACK_TOAST);
    } catch (error) {
      console.error("Send back error:", error);
      toast({ title: "Bestand maken mislukt", variant: "destructive" });
    }
  };
  const sendBackButton = received && myJudgements.length > 0 && (
    <Button variant="outline" onClick={handleSendBack} title="Maak een bestand met je oordelen voor je collega">
      <Send className="w-4 h-4 sm:mr-2" />
      <span className="sr-only sm:not-sr-only">Stuur terug</span>
    </Button>
  );

  // ─── No pairs ───
  if (!order) {
    return (
      <div className="min-h-screen bg-background">
        <div className="border-b bg-card">
          <div className="max-w-7xl mx-auto p-4">
            <div className="flex items-center justify-between mb-4 gap-2">
              <Button variant="ghost" onClick={() => navigate("/")}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Terug
              </Button>
              <div className="flex items-center gap-2 flex-shrink-0">
                {myJudgements.length > 0 && (
                  <Button variant="outline" size="sm" onClick={() => setMyJudgementsOpen(true)}>
                    <ClipboardList className="w-4 h-4 mr-1" />
                    <span className="hidden sm:inline">Mijn oordelen </span>
                    ({myJudgements.length})
                  </Button>
                )}
                {sendBackButton}
                <HeaderNav />
              </div>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold">{assignment?.title}</h1>
            {raterName && (
              <p className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5">
                beoordelaar: <strong>{raterName}</strong>
                <button
                  onClick={resetRaterPrompt}
                  className="text-muted-foreground hover:text-foreground"
                  title="Naam wijzigen"
                  aria-label="Naam wijzigen"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </p>
            )}
          </div>
        </div>
        <div className="max-w-3xl mx-auto p-8">
          <Card className="shadow-lg">
            <CardContent className="p-6 space-y-4">
              <p className="text-lg font-medium">Alle teksten zijn vergeleken</p>
              <p className="text-sm text-muted-foreground">
                Er zijn geen nieuwe vergelijkingen meer nodig. Dit kan betekenen:
              </p>
              <ul className="text-sm text-muted-foreground list-disc ml-5 space-y-1">
                <li>Alle teksten zijn voldoende met elkaar vergeleken</li>
                <li>Of er zijn nog maar 1 of 0 teksten — voeg er meer toe via het dashboard</li>
              </ul>
              <p className="text-sm text-muted-foreground">
                Je kunt nu de resultaten bekijken, of probeer opnieuw te laden als je denkt dat er nog vergelijkingen open staan.
              </p>
              <div className="flex gap-2">
                <Button variant="default" onClick={() => navigate(`/results/${assignment?.id}`)}>
                  Bekijk resultaten
                </Button>
                <Button variant="outline" onClick={loadData}>
                  Opnieuw laden
                </Button>
              </div>
            </CardContent>
          </Card>
          <div className="mt-6">{manualPairSelector}</div>
        </div>

        {/* My Judgements dialog (PLAN-19) */}
        <MyJudgementsDialog
          open={myJudgementsOpen}
          onOpenChange={setMyJudgementsOpen}
          judgements={myJudgements}
          allTexts={allTexts}
          onRevise={(textAId, textBId, oldJudgementId) => {
            setManualTextAId(String(textAId));
            setManualTextBId(String(textBId));
            setSupersedesId(oldJudgementId);
            setManualActive(true);
            setManualOpen(false);
          }}
        />
      </div>
    );
  }

  // ─── Main comparison UI ───
  const { left: leftText, right: rightText } = order;
  const progress = expectedTotal > 0 ? Math.min((totalJudgements / expectedTotal) * 100, 100) : 0;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="border-b bg-card">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3">
          <div className="flex items-center justify-between mb-3 gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Button variant="ghost" size="icon" onClick={() => navigate("/")} aria-label="Terug naar overzicht" title="Terug naar overzicht">
                <ArrowLeft className="w-4 h-4" />
              </Button>
              <div className="min-w-0">
                <h1 className="text-lg font-bold truncate">{assignment?.title}</h1>
                <p className="text-sm text-muted-foreground flex items-center flex-wrap gap-x-1">
                  {totalJudgements} van ca. {expectedTotal} vergelijkingen
                  {raterName && (
                    <span className="inline-flex items-center gap-1">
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
            <div className="flex items-center gap-2 flex-shrink-0">
              {myJudgements.length > 0 && (
                <Button variant="outline" onClick={() => setMyJudgementsOpen(true)}>
                  <ClipboardList className="w-4 h-4 sm:mr-2" />
                  <span className="hidden sm:inline">Mijn oordelen</span>
                  <span className="ml-1">({myJudgements.length})</span>
                </Button>
              )}
              {sendBackButton}
              <HeaderNav />
            </div>
          </div>
          <Progress value={progress} className="h-2 bg-muted" aria-label="Voortgang" />
        </div>
      </div>

      {/* Comparison Area */}
      <div className="max-w-7xl mx-auto p-3 sm:p-6">
        {/* Reliability advice */}
        {reliabilityAdvice && reliabilityAdvice.corePercentage > 80 && (
          <Alert
            className={`mb-4 ${reliabilityAdvice.isReliable ? "bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800" : "bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800"}`}
          >
            <Info className="h-4 w-4" />
            <AlertDescription className="ml-2">
              <div className="font-medium mb-1">
                {reliabilityAdvice.isReliable
                  ? "✓ Advies: Resultaten zijn betrouwbaar"
                  : "ℹ️ Advies: Meer vergelijkingen aanbevolen"}
              </div>
              <div className="text-sm text-muted-foreground">
                {reliabilityAdvice.message} Je kunt altijd doorgaan met beoordelen of{" "}
                <button
                  onClick={() => navigate(`/results/${assignment?.id}`)}
                  className="underline hover:text-foreground"
                >
                  bekijk de huidige resultaten
                </button>
                .
              </div>
            </AlertDescription>
          </Alert>
        )}

        {/* Tie rate nudge (PLAN-9) */}
        {tieRate > 0.4 && (
          <Alert className="mb-4 bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-800">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription className="ml-2">
              <div className="text-sm">
                <strong>Tip:</strong> Je kiest vaak "Gelijkwaardig" ({Math.round(tieRate * 100)}%). Probeer vaker een keuze te maken, ook als het verschil klein is. Dat maakt de resultaten nauwkeuriger.
              </div>
            </AlertDescription>
          </Alert>
        )}

        {/* Manual pair / revision indicator */}
        {isManualPair && (
          <Alert className={`mb-4 ${supersedesId ? "bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-800" : "bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800"}`}>
            {supersedesId ? <RotateCcw className="h-4 w-4" /> : <Shuffle className="h-4 w-4" />}
            <AlertDescription className="ml-2 flex items-center justify-between">
              <span className="text-sm">
                {supersedesId
                  ? <>Je <strong>herziet</strong> een eerder oordeel. Het nieuwe oordeel vervangt het oude.</>
                  : <>Je vergelijkt nu een <strong>zelf gekozen paar</strong>. Het oordeel telt gewoon mee.</>}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { setManualActive(false); setManualTextAId(""); setManualTextBId(""); setSupersedesId(undefined); }}
              >
                Annuleren
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* Leerdoel: leidraad voor beoordelaars */}
        {assignment?.leerdoel && (
          <div className="mb-4 rounded-lg border bg-muted/40 px-4 py-3 text-sm">
            <span className="font-medium">Leerdoel: </span>
            {assignment.leerdoel}
          </div>
        )}

        {/* Keuze: blijft vanaf tabletbreedte in beeld tijdens het lezen */}
        <div className="sm:sticky sm:top-0 z-10 bg-background pb-4 pt-1">
          <h2 className="text-lg font-semibold">Welke tekst is beter?</h2>
          <p className="text-sm text-muted-foreground mb-3">
            Lees beide teksten en kies de betere, ook als het verschil klein is.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 sm:gap-6">
            <Button
              onClick={() => choose("left")}
              disabled={saving}
              className="h-14 text-base font-semibold bg-[hsl(var(--choice-a))] hover:bg-[hsl(var(--choice-a))] hover:opacity-90 text-white"
            >
              <span className="truncate">{leftText.anonymizedName} is beter</span>
              <kbd className="hidden lg:inline ml-2 text-xs font-normal">toets A</kbd>
            </Button>
            <Button
              variant="outline"
              onClick={() => choose("equal")}
              disabled={saving}
              className="h-14 text-base order-last sm:order-none"
            >
              Gelijkwaardig
              <kbd className="hidden lg:inline ml-2 text-xs font-normal">toets T</kbd>
            </Button>
            <Button
              onClick={() => choose("right")}
              disabled={saving}
              className="h-14 text-base font-semibold bg-[hsl(var(--choice-b))] hover:bg-[hsl(var(--choice-b))] hover:opacity-90 text-white"
            >
              <span className="truncate">{rightText.anonymizedName} is beter</span>
              <kbd className="hidden lg:inline ml-2 text-xs font-normal">toets B</kbd>
            </Button>
          </div>
        </div>

        {/* Teksten, met de opmerking onder de tekst waar hij bij hoort */}
        <div className="grid sm:grid-cols-2 gap-6">
          {([
            [leftText, "bg-[hsl(var(--choice-a))] text-white", commentLeft],
            [rightText, "bg-[hsl(var(--choice-b))] text-white", commentRight],
          ] as const).map(([text, colorClass, comment]) => (
            <div key={text.id} className="min-w-0 space-y-4">
              <TextCard text={text} colorClass={colorClass} />
              <div>
                <label htmlFor={`comment-${text.id}`} className="text-sm font-medium">
                  Opmerking bij {text.anonymizedName} <span className="font-normal text-muted-foreground">(optioneel)</span>
                </label>
                <Textarea
                  id={`comment-${text.id}`}
                  value={comment}
                  onChange={(e) => setComments(prev => ({ ...prev, [text.id!]: e.target.value }))}
                  placeholder="Bijv. 'goede opbouw' of 'veel spelfouten'"
                  rows={2}
                  className="mt-2"
                />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Je ziet opmerkingen terug bij de resultaten en in de leerlingfeedback. Ze tellen niet mee voor het cijfer.
        </p>

        {!isManualPair && (
          <div className="mt-8 space-y-4">
            <TextProgressCard items={textProgress} />
            {manualPairSelector}
          </div>
        )}
      </div>

      {/* My Judgements dialog (PLAN-19) */}
      <MyJudgementsDialog
        open={myJudgementsOpen}
        onOpenChange={setMyJudgementsOpen}
        judgements={myJudgements}
        allTexts={allTexts}
        onRevise={(textAId, textBId, oldJudgementId) => {
          setManualTextAId(String(textAId));
          setManualTextBId(String(textBId));
          setSupersedesId(oldJudgementId);
          setManualActive(true);
          setManualOpen(false);
        }}
      />
    </div>
  );
};

export default Compare;
