import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  const grades = results.filter(hasResult).map(r => r.anchoredGrade ?? r.grade);
  const actual = { low: Math.min(...grades), high: Math.max(...grades) };
  const { low, high } = band ?? actual;
  const [lowInput, setLowInput] = useState(formatGrade(low));
  const [highInput, setHighInput] = useState(formatGrade(high));
  const [error, setError] = useState("");
  // Elk apart: wie het laagste cijfer invult en doortabt, typt al in het andere veld als de cijfers binnenkomen
  useEffect(() => setLowInput(formatGrade(low)), [low]);
  useEffect(() => setHighInput(formatGrade(high)), [high]);

  // Wat het laatst is bewaard: bij een snelle tweede aanpassing zijn de cijfers op het scherm nog die van ervoor
  const saved = useRef({ low, high, band: !!band, rounding });
  useEffect(() => { saved.current = { low, high, band: !!band, rounding }; }, [low, high, band, rounding]);

  if (grades.length === 0) return null;

  const save = (next: typeof actual, keepBand: boolean, step: typeof rounding) => {
    saved.current = { ...next, band: keepBand, rounding: step };
    onSave({ gradeBand: keepBand ? next : undefined, gradeRounding: step });
  };

  const showCurrent = () => {
    setLowInput(formatGrade(saved.current.low));
    setHighInput(formatGrade(saved.current.high));
    setError("");
  };

  const problem = (next: typeof actual, step: number) => {
    const values = [next.low, next.high];
    if (!values.every(v => v >= 1 && v <= 10)) return "Vul cijfers in van 1 tot en met 10.";
    if (values.some(v => Math.abs(roundTo(v, step) - v) > 1e-9)) return `Je rondt af op ${stepLabel(step)}. Kies een laagste en hoogste cijfer die daarbij passen.`;
    if (next.low >= next.high) return "Het laagste cijfer moet lager zijn dan het hoogste.";
    const outside = anchors.find(a => roundTo(a.grade, step) < next.low || roundTo(a.grade, step) > next.high);
    return outside ? `Je hebt een tekst vastgezet op ${formatGrade(outside.grade)}. Dat cijfer moet ertussen passen.` : "";
  };

  const apply = (step = saved.current.rounding) => {
    const last = saved.current;
    let next = { low: parseDecimal(lowInput), high: parseDecimal(highInput) };
    const changed = next.low !== last.low || next.high !== last.high;
    if (step === last.rounding && !changed) return showCurrent();
    if (step !== last.rounding) next = { low: roundTo(next.low, step), high: roundTo(next.high, step) };
    const keepBand = last.band || changed;
    const wrong = keepBand ? problem(next, step) : "";
    setError(wrong);
    if (!wrong) save(next, keepBand, step);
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
        onChange={(e) => { setValue(e.target.value); setError(""); }}
        onBlur={() => apply()}
        onKeyDown={(e) => { if (e.key === "Enter") apply(); }}
        className="w-16 text-center font-bold bg-card"
      />
    </div>
  );

  // Een vast cijfer schuift teksten soms tegen een grens aan; dan valt hun onderlinge verschil weg
  const atEnds = band ? [band.low, band.high].map(end => ({ end, count: grades.filter(g => g === end).length }))
    .filter(e => e.count > 1).map(e => ` ${e.count} teksten krijgen een ${formatGrade(e.end)}.`).join("") : "";
  const moved = band && (actual.low !== band.low || actual.high !== band.high);
  const note = !band ? "Pas je ze aan, dan krijgt de zwakste tekst het laagste en de sterkste het hoogste cijfer."
    : !moved ? ""
    : grades.length > 1 && results.some(r => r.anchoredGrade != null) ? `Je vaste cijfers gaan voor: de cijfers lopen nu van ${formatGrade(actual.low)} tot ${formatGrade(actual.high)}.${atEnds}`
    : "De teksten staan nog gelijk. Daarom krijgen ze het cijfer in het midden.";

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
          <Button variant="ghost" size="sm" className="-ml-3" onClick={() => { showCurrent(); save(saved.current, false, saved.current.rounding); }}>
            Terug naar automatisch
          </Button>
        )}
      </div>
      <p id="bandbreedte-uitleg" aria-live="polite" className={error ? "text-sm font-semibold text-destructive dark:text-red-400" : "text-sm text-muted-foreground"}>{error || note}</p>
    </section>
  );
}
