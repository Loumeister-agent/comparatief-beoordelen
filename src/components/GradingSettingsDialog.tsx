import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { saveAssignmentMeta } from "@/lib/assignment-meta";
import { db } from "@/lib/db";
import { useToast } from "@/hooks/use-toast";
import { formatGrade, parseDecimal } from "@/lib/utils";

// Als tekst: een getalveld maakt in een Nederlandse browser van 6.5 een 5
const asInput = (value: number) => String(value).replace(".", ",");

interface GradingSettingsDialogProps {
  assignmentId: number;
  assignmentTitle: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const GradingSettingsDialog = ({
  assignmentId,
  assignmentTitle,
  open,
  onOpenChange,
}: GradingSettingsDialogProps) => {
  const { toast } = useToast();
  const [gradeBase, setGradeBase] = useState("7");
  const [gradeScale, setGradeScale] = useState("1,2");
  const [gradeRounding, setGradeRounding] = useState<0.1 | 0.5 | 1>(0.1);
  const base = parseDecimal(gradeBase);
  const scale = parseDecimal(gradeScale);
  const baseValid = base >= 1 && base <= 10;
  const scaleValid = scale > 0 && scale <= 5;

  useEffect(() => {
    if (open) {
      loadSettings();
    }
  }, [open, assignmentId]);

  const loadSettings = async () => {
    const meta = await db.assignmentMeta.get(assignmentId);
    // Altijd alles zetten: het venster blijft bestaan en toont anders de waarden van een vorige opdracht
    setGradeBase(asInput(meta?.gradeBase ?? 7));
    setGradeScale(asInput(meta?.gradeScale ?? 1.2));
    setGradeRounding(meta?.gradeRounding ?? 0.1);
  };

  const handleSave = async () => {
    if (!baseValid || !scaleValid) {
      toast({
        title: baseValid ? "Ongeldige spreiding" : "Ongeldig basiscijfer",
        description: baseValid ? "Vul een getal in boven 0 en tot en met 5, bijvoorbeeld 1,2." : "Vul een getal in van 1 tot en met 10, bijvoorbeeld 6,5.",
        variant: "destructive",
      });
      return;
    }
    try {
      await saveAssignmentMeta(assignmentId, {
        gradeBase: base,
        gradeScale: scale,
        gradeRounding,
      });

      toast({
        title: "Instellingen opgeslagen",
        description: "Cijferberekening aangepast",
      });

      onOpenChange(false);
    } catch (error) {
      console.error("Error saving grading settings:", error);
      toast({
        title: "Fout bij opslaan",
        variant: "destructive",
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-md">
        <DialogHeader>
          <DialogTitle>Cijferinstellingen - {assignmentTitle}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          <p className="text-sm text-muted-foreground">
            De cijfers worden berekend ten opzichte van het klasgemiddelde. De gemiddelde leerling krijgt altijd het basiscijfer.
          </p>

          <div className="space-y-2">
            <Label htmlFor="gradeBase">Basiscijfer</Label>
            <Input
              id="gradeBase"
              inputMode="decimal"
              aria-invalid={!baseValid}
              value={gradeBase}
              onChange={(e) => setGradeBase(e.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              Welk cijfer krijgt een gemiddelde leerling? (standaard: 7,0)
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="gradeScale">Spreiding</Label>
            <Input
              id="gradeScale"
              inputMode="decimal"
              aria-invalid={!scaleValid}
              value={gradeScale}
              onChange={(e) => setGradeScale(e.target.value)}
            />
            <p className="text-sm text-muted-foreground">
              Hoe ver liggen de cijfers uit elkaar? Hoger = meer verschil tussen leerlingen. (standaard: 1,2)
            </p>
          </div>

          <div className="space-y-2">
            <Label>Afronden op</Label>
            <div className="flex gap-1">
              {([0.1, 0.5, 1] as const).map((opt) => (
                <Button
                  key={opt}
                  type="button"
                  variant={gradeRounding === opt ? "default" : "outline"}
                  size="sm"
                  onClick={() => setGradeRounding(opt)}
                  className="flex-1"
                >
                  {opt === 1 ? '1' : opt === 0.5 ? '0,5' : '0,1'}
                </Button>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              Op welk getal worden de cijfers afgerond? (standaard: 0,1)
            </p>
          </div>

          {baseValid && scaleValid && <div className="bg-muted/50 p-3 rounded-lg">
            <p className="text-sm text-muted-foreground">
              <strong>Voorbeeld:</strong> Met basiscijfer {asInput(base)} en spreiding {asInput(scale)} krijgt de beste leerling ongeveer een <strong>{formatGrade(Math.min(10, base + 2 * scale))}</strong> en de zwakste ongeveer een <strong>{formatGrade(Math.max(1, base - 2 * scale))}</strong>.
            </p>
          </div>}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Annuleren
            </Button>
            <Button onClick={handleSave}>Opslaan</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
