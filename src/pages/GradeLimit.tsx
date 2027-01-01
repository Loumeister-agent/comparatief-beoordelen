// Hulp bij de grens voldoende/onvoldoende: twee teksten rond de grens lezen en het cijfer op de inhoud vastzetten.
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeaderNav } from "@/components/HeaderNav";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TextPair } from "@/components/compare/TextPair";
import { AnchorDialog } from "@/components/results/AnchorDialog";
import { GradeSmear } from "@/components/results/GradeSmear";
import { useResultsData } from "@/hooks/use-results-data";
import { fitAnchors, gradeSlope } from "@/lib/anchor-grading";
import { hasResult } from "@/lib/export";
import { canSetLimit, DEFAULT_LIMIT, nextAtLimit } from "@/lib/grade-limit";
import { gradeRange } from "@/lib/grade-line";
import { GRADES_FROM } from "@/lib/per-text";
import { formatGrade, parseDecimal } from "@/lib/utils";

const GradeLimit = () => {
  const navigate = useNavigate();
  const { assignment, texts, results, loading, anchors, gradingConfig, names, saveAnchor, removeAnchor } = useResultsData();
  const [limitInput, setLimitInput] = useState(formatGrade(DEFAULT_LIMIT));
  const [limit, setLimit] = useState(DEFAULT_LIMIT);
  // Het paar blijft staan als een vast cijfer alles verschuift; pas bij "Volgende" kijkt de app opnieuw
  const [pairs, setPairs] = useState<([number, number] | null)[]>([]);
  const [target, setTarget] = useState<{ textId: number; name: string; currentGrade: number; shownGrade: number } | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const graded = useMemo(() => {
    const placed = results.filter(hasResult);
    const slope = gradeSlope(placed, anchors, gradingConfig);
    const fit = fitAnchors(placed.map((r) => ({ textId: r.textId!, theta: r.theta })), anchors, gradingConfig);
    const mean = placed.reduce((sum, r) => sum + r.theta, 0) / placed.length;
    return placed.map((r) => ({
      textId: r.textId!,
      calculated: r.grade,
      grade: r.anchoredGrade ?? r.grade,
      exact: fit ? fit.a + fit.b * r.theta : gradingConfig.base + slope * (r.theta - mean),
      error: slope * r.standardError,
    }));
  }, [results, anchors, gradingConfig]);
  useEffect(() => {
    if (pairs.length === 0 && canSetLimit(results)) setPairs([nextAtLimit(graded, limit, [])]);
  }, [pairs, results, graded, limit]);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const step = pairs.length;
  useEffect(() => {
    if (step < 2) return;
    headingRef.current?.focus();
    window.scrollTo(0, 0);
  }, [step]);

  if (loading || !assignment || (pairs.length === 0 && canSetLimit(results))) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Laden...</p>
      </div>
    );
  }

  const toResults = () => navigate(`/results/${assignment.id}`);
  const shown = pairs.at(-1);
  const sheets = shown?.map((id) => ({ text: texts.find((t) => t.id === id)!, ...graded.find((g) => g.textId === id)! }));
  const next = shown && nextAtLimit(graded, limit, pairs.flatMap((p) => p ?? []));
  const range = gradeRange([limit, ...(sheets ?? []).flatMap((s) => [s.grade, s.exact - s.error, s.exact + s.error])]);
  const within = (grade: number) => formatGrade(Math.min(gradingConfig.max, Math.max(gradingConfig.min, grade)));
  const oneSide = graded.every((g) => g.grade >= limit) ? "Alle teksten staan op of boven" : graded.every((g) => g.grade < limit) ? "Alle teksten staan onder" : "";

  const changeLimit = (value: string) => {
    setLimitInput(value);
    const typed = parseDecimal(value);
    if (!(typed >= 1 && typed <= 10)) return; // ook buiten de gekozen bandbreedte: 5,5 blijft de grens
    setLimit(typed);
    setPairs([nextAtLimit(graded, typed, [])]); // niet leeg: dan verdwijnt het invoerveld even en daarmee de cursor
  };

  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="ghost" size="icon" onClick={toResults} aria-label="Terug naar resultaten" title="Terug naar resultaten">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold leading-tight line-clamp-2 [overflow-wrap:anywhere]">{assignment.title}</h1>
            <p className="text-sm text-muted-foreground">Grens voldoende/onvoldoende</p>
          </div>
        </div>
        <HeaderNav />
      </div>

      {!sheets ? (
        <div className="max-w-3xl mx-auto p-8 space-y-4">
          <p className="text-2xl font-extrabold">Er is nog te weinig vergeleken om een grens te bepalen</p>
          <p>Dit kan vanaf gemiddeld {GRADES_FROM} vergelijkingen per tekst.</p>
          <Button onClick={toResults}>Bekijk resultaten</Button>
        </div>
      ) : (
        <div className={`${sheets.some((s) => s.text.pages) ? "max-w-[100rem]" : "max-w-6xl"} mx-auto p-3 pb-44 sm:px-6 sm:py-5`}>
          <div className="sm:sticky sm:top-0 z-10 bg-desk pb-4 pt-1">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 mb-3">
              <div className="max-w-prose">
                <h2 ref={headingRef} tabIndex={-1} className="text-xl sm:text-2xl font-extrabold leading-tight outline-none">Past het cijfer bij wat je leest?</h2>
                <p className="text-sm text-muted-foreground">
                  {oneSide && `${oneSide} ${formatGrade(limit)}. `}
                  Raakt de veeg de streepjeslijn, dan kan de tekst ook aan de andere kant van {formatGrade(limit)} horen.
                </p>
              </div>
              <div className="flex items-center gap-2 max-sm:w-full">
                <Label htmlFor="grens">Grens</Label>
                <Input id="grens" inputMode="decimal" value={limitInput} onChange={(e) => changeLimit(e.target.value)} onBlur={() => setLimitInput(formatGrade(limit))} className="w-16 text-center font-bold bg-card" />
                <div className="ml-auto flex gap-2">
                  {pairs.length > 1 && <Button variant="ghost" onClick={() => setPairs(pairs.slice(0, -1))}>Vorige</Button>}
                  {next ? <Button variant="outline" onClick={() => setPairs([...pairs, next])}>Volgende</Button>
                    : <Button variant="outline" onClick={toResults}>Klaar</Button>}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:gap-6 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:bg-desk max-sm:p-3">
              {sheets.map(({ text, textId, calculated, grade, exact, error }) => {
                const fixed = anchors.find((a) => a.textId === textId);
                return (
                  <section key={textId} aria-label={`Cijfer van ${text.anonymizedName}`} className="rounded-lg bg-card shadow-sm p-3 sm:px-5 flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold line-clamp-2 [overflow-wrap:anywhere]">{text.anonymizedName}</span>
                      <strong className="text-2xl font-extrabold lining-nums tabular-nums">{formatGrade(grade)}</strong>
                    </div>
                    <GradeSmear grade={grade} exact={exact} error={error} range={range} limit={limit} />
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                      <p className="text-sm text-muted-foreground">
                        Waarschijnlijk {within(exact - error)} tot {within(exact + error)}
                        {fixed && <span className="block">Vastgezet op {formatGrade(fixed.grade)}</span>}
                      </p>
                      <Button
                        size="sm"
                        className="max-sm:w-full"
                        aria-label={`${fixed ? "Vast cijfer aanpassen" : "Cijfer vastzetten"} voor ${text.anonymizedName}`}
                        onClick={() => { setTarget({ textId, name: text.anonymizedName, currentGrade: calculated, shownGrade: grade }); setDialogOpen(true); }}
                      >
                        {fixed ? "Pas aan" : "Zet cijfer vast"}
                      </Button>
                    </div>
                  </section>
                );
              })}
            </div>
          </div>

          <TextPair left={sheets[0].text} right={sheets[1].text} names={names} className="max-sm:h-[calc(100svh-24rem)]" />
        </div>
      )}

      <AnchorDialog open={dialogOpen} onOpenChange={setDialogOpen} target={target} results={results} anchors={anchors} gradingConfig={gradingConfig} onSave={saveAnchor} onRemove={removeAnchor} />
    </div>
  );
};

export default GradeLimit;
