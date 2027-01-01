import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sameGradeNote } from "@/lib/anchor-grading";
import type { GradingConfig } from "@/hooks/use-results-data";
import type { Anchor, AssignmentMeta } from "@/lib/db";
import { hasResult, type ExportData } from "@/lib/export";
import { formatGrade, parseDecimal, roundTo } from "@/lib/utils";

interface GradeBandFieldsProps {
  results: ExportData[];
  anchors: Anchor[];
  grading: GradingConfig;
  onSave: (settings: Pick<AssignmentMeta, "gradeBand" | "gradeRounding">) => void;
}

const STEPS = [0.1, 0.5, 1] as const;
const stepLabel = (step: number) => String(step).replace(".", ",");

/** Laagste en hoogste cijfer: toont de bandbreedte van nu, en aanpassen werkt meteen door in de cijferlijn eronder. */
export function GradeBandFields({ results, anchors, grading, onSave }: GradeBandFieldsProps) {
  const { band, rounding } = grading;
  const placed = results.filter(hasResult);
  const grades = placed.map(r => r.anchoredGrade ?? r.grade);
  const actual = { low: Math.min(...grades), high: Math.max(...grades) };
  const { low, high } = grading.chosenBand ?? actual;
  const lowShown = formatGrade(roundTo(low, rounding));
  const highShown = formatGrade(roundTo(high, rounding));
  const [lowInput, setLowInput] = useState(lowShown);
  const [highInput, setHighInput] = useState(highShown);
  const [error, setError] = useState("");
  // Elk apart: wie het laagste cijfer invult en doortabt, typt al in het andere veld als de cijfers binnenkomen
  useEffect(() => setLowInput(lowShown), [lowShown]);
  useEffect(() => setHighInput(highShown), [highShown]);

  // Wat het laatst is bewaard: bij een snelle tweede aanpassing zijn de cijfers op het scherm nog die van ervoor
  const saved = useRef({ low, high, band: !!band, rounding });
  useEffect(() => { saved.current = { low, high, band: !!band, rounding }; }, [low, high, band, rounding]);

  const typing = useRef(false); // wie de cijfers die er al staan zelf intypt, kiest ze ook

  if (grades.length === 0) return null;

  const save = (next: typeof actual, keepBand: boolean, step: typeof rounding) => {
    saved.current = { ...next, band: keepBand, rounding: step };
    onSave({ gradeBand: keepBand ? next : undefined, gradeRounding: step });
  };

  const showCurrent = () => {
    const last = saved.current;
    setLowInput(formatGrade(roundTo(last.low, last.rounding)));
    setHighInput(formatGrade(roundTo(last.high, last.rounding)));
    setError("");
  };

  const apply = (step = saved.current.rounding) => {
    const last = saved.current;
    const chosen = typing.current && !last.band;
    typing.current = false;
    // Een veld toont de grens afgerond; wie er niets aan verandert, houdt het cijfer dat hij koos
    const read = (input: string, end: number) => {
      const typed = parseDecimal(input);
      return typed === roundTo(end, last.rounding) ? end : typed;
    };
    const next = { low: read(lowInput, last.low), high: read(highInput, last.high) };
    const edited = [...(next.low !== last.low ? [next.low] : []), ...(next.high !== last.high ? [next.high] : [])];
    if (step === last.rounding && edited.length === 0 && !chosen) return showCurrent();
    const keepBand = last.band || chosen || edited.length > 0;
    const wrong = !keepBand ? ""
      : ![next.low, next.high].every(v => v >= 1 && v <= 10) ? "Vul cijfers in van 1 tot en met 10."
      : step === last.rounding && edited.some(v => Math.abs(roundTo(v, step) - v) > 1e-9) ? `Je rondt af op ${stepLabel(step)}. Kies een laagste en hoogste cijfer die daarbij passen.`
      : roundTo(next.low, step) >= roundTo(next.high, step) ? "Het laagste cijfer moet lager zijn dan het hoogste." : "";
    setError(wrong);
    if (!wrong) {
      save(next, keepBand, step);
      showCurrent();
    }
  };

  const field = (id: string, label: string, value: string, setValue: (value: string) => void) => (
    <div className="flex items-center gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode="decimal"
        value={value}
        aria-invalid={!!error}
        aria-describedby="bandbreedte-uitleg"
        onChange={(e) => { typing.current = true; setValue(e.target.value); setError(""); }}
        onBlur={() => apply()}
        onKeyDown={(e) => { if (e.key === "Enter") apply(); }}
        className="w-16 text-center font-bold bg-card"
      />
    </div>
  );

  const moved = band && (actual.low !== band.low || actual.high !== band.high);
  const same = sameGradeNote(placed, anchors, grading);
  const note = !band ? "Pas je ze aan, dan krijgt de zwakste tekst het laagste en de sterkste het hoogste cijfer."
    : placed.some(r => r.anchoredGrade != null) ? (moved || same ? `Je vaste cijfers gaan voor: de cijfers lopen nu van ${formatGrade(actual.low)} tot ${formatGrade(actual.high)}.${same}` : "")
    : moved ? "De teksten staan nog gelijk. Daarom krijgen ze het cijfer in het midden." : "";

  return (
    <section aria-label="Bandbreedte van de cijfers" className="px-5 sm:px-8 space-y-2 no-print">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {field("laagste-cijfer", "Laagste cijfer", lowInput, setLowInput)}
        {field("hoogste-cijfer", "Hoogste cijfer", highInput, setHighInput)}
        <div role="group" aria-labelledby="afronden-op" className="flex items-center gap-2">
          <span id="afronden-op" className="text-sm font-medium">Afronden op</span>
          <div className="flex gap-1">
            {STEPS.map(step => (
              <Button key={step} type="button" size="sm" variant={rounding === step ? "default" : "outline"} aria-pressed={rounding === step} onClick={() => apply(step)}>
                {stepLabel(step)}
              </Button>
            ))}
          </div>
        </div>
        {band && (
          <Button variant="ghost" size="sm" className="-ml-3" onClick={() => { typing.current = false; showCurrent(); save(saved.current, false, saved.current.rounding); }}>
            Terug naar automatisch
          </Button>
        )}
      </div>
      <p id="bandbreedte-uitleg" aria-live="polite" className={error ? "text-sm font-semibold text-destructive dark:text-red-400" : "text-sm text-muted-foreground"}>{error || note}</p>
    </section>
  );
}
