// src/components/results/AnchorDialog.tsx
import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatGrade, parseDecimal, roundTo } from "@/lib/utils";
import { previewAnchor, sameGradeNote } from "@/lib/anchor-grading";
import { hasResult, type ExportData } from "@/lib/export";
import { useToast } from "@/hooks/use-toast";
import type { Anchor } from "@/lib/db";
import type { GradingConfig } from "@/hooks/use-results-data";

interface AnchorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: { textId: number; name: string; currentGrade?: number; shownGrade?: number } | null;
  results: ExportData[];
  anchors: Anchor[];
  gradingConfig: GradingConfig;
  onSave: (textId: number, grade: number) => Promise<void>;
  onRemove: (textId: number) => Promise<void>;
}

export function AnchorDialog({ open, onOpenChange, target, results, anchors, gradingConfig, onSave, onRemove }: AnchorDialogProps) {
  const { toast } = useToast();
  const [gradeInput, setGradeInput] = useState("");

  useEffect(() => {
    if (target) {
      const existing = anchors.find(a => a.textId === target.textId);
      const grade = existing ? existing.grade : target.shownGrade ?? target.currentGrade;
      setGradeInput(grade == null ? "" : formatGrade(grade));
    }
  }, [target, anchors]);

  // Een vast cijfer mag buiten het gekozen laagste en hoogste cijfer liggen
  const { band, rounding } = gradingConfig;
  const [min, max] = band ? [1, 10] : [gradingConfig.min, gradingConfig.max];

  const handleSave = async () => {
    if (!target) return;
    const grade = parseDecimal(gradeInput);
    if (isNaN(grade) || grade < min || grade > max) {
      toast({ title: "Ongeldig cijfer", description: `Voer een cijfer in van ${formatGrade(min)} tot en met ${formatGrade(max)}`, variant: "destructive" });
      return;
    }
    await onSave(target.textId, grade);
    onOpenChange(false);
  };

  const typed = parseDecimal(gradeInput);
  const placed = results.filter(hasResult);
  const preview = target && typed >= min && typed <= max && placed.some(r => r.textId === target.textId)
    ? previewAnchor(placed, anchors, { textId: target.textId, grade: typed }, gradingConfig) : null;
  const same = preview ? sameGradeNote(placed, [...anchors.filter(a => a.textId !== target!.textId), { textId: target!.textId, grade: typed }], gradingConfig, " bij de resultaten") : "";
  const outside = band && (roundTo(typed, rounding) < band.low || roundTo(typed, rounding) > band.high);

  const isExistingAnchor = target ? anchors.some(a => a.textId === target.textId) : false;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Cijfer vastzetten</DialogTitle>
        </DialogHeader>
        {target && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Welk cijfer hoort bij <strong>{target.name}</strong>? De app past de andere cijfers daarop aan.
            </p>
            <div className="flex items-center gap-3">
              <Input
                inputMode="decimal"
                value={gradeInput}
                onChange={(e) => setGradeInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); }}
                className="w-24 text-center text-lg font-bold"
                aria-label={`Cijfer voor ${target.name}`}
                autoFocus
              />
              <span className="text-sm text-muted-foreground">
                {target.currentGrade == null ? "(nog geen cijfer berekend)" : `(berekend: ${formatGrade(target.currentGrade)})`}
              </span>
            </div>
            {preview && (
              <p className="text-sm" aria-live="polite">
                De cijfers lopen dan van {formatGrade(roundTo(preview.low, rounding))} tot {formatGrade(roundTo(preview.high, rounding))}.
                {outside && ` Je koos zelf ${formatGrade(band.low)} tot ${formatGrade(band.high)}, maar een vast cijfer gaat voor.`}
                {same && <strong className="block">{same.trim()}</strong>}
                {preview.stretched && <strong className="block">Let op: de verschillen tussen alle teksten veranderen hierdoor sterk.</strong>}
              </p>
            )}
            <div className="flex justify-between">
              {isExistingAnchor && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive dark:text-red-400 dark:hover:text-red-400"
                  onClick={async () => {
                    await onRemove(target.textId);
                    onOpenChange(false);
                  }}
                >
                  Niet meer vastzetten
                </Button>
              )}
              <div className="flex gap-2 ml-auto">
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  Annuleren
                </Button>
                <Button onClick={handleSave}>
                  Opslaan
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
