import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PerTextChoice } from "@/components/PerTextChoice";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/db";
import { average, GRADES_FROM, groupsOnly, hasNoChoice, perTextOf, workload } from "@/lib/per-text";
import { comparisonsLeft, countPerText, getCountedJudgements } from "@/lib/reliability-status";

interface PerTextDialogProps {
  assignmentId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  /** Na een eerste ronde: stel meteen een aantal voor dat cijfers geeft */
  forGrades?: boolean;
}

export function PerTextDialog({ assignmentId, open, onOpenChange, onSaved, forGrades }: PerTextDialogProps) {
  const { toast } = useToast();
  const [texts, setTexts] = useState(0);
  const [counts, setCounts] = useState<number[]>([]);
  const [graded, setGraded] = useState(false);
  const [perText, setPerText] = useState(GRADES_FROM);
  const [older, setOlder] = useState<number | null>(null); // aantal van een opdracht van vóór deze keuze

  useEffect(() => {
    if (!open) return;
    void (async () => {
      const all = await db.texts.where("assignmentId").equals(assignmentId).toArray();
      const count = all.length;
      const judged = countPerText(all, getCountedJudgements(await db.judgements.where("assignmentId").equals(assignmentId).toArray()));
      const assignment = await db.assignments.get(assignmentId);
      const current = perTextOf(assignment, count);
      setOlder(hasNoChoice(assignment) ? current : null);
      setPerText(forGrades ? Math.max(GRADES_FROM, current) : current);
      setCounts(judged);
      setGraded(!hasNoChoice(assignment) && !groupsOnly(assignment, judged));
      setTexts(count);
    })();
  }, [open, assignmentId, forGrades]);

  const done = counts.reduce((a, b) => a + b, 0) / 2;
  const left = comparisonsLeft(counts, perText);

  const save = async () => {
    try {
      // Ongewijzigd opslaan mag een oudere opdracht haar cijfers niet kosten
      if (perText !== older) await db.assignments.update(assignmentId, { comparisonsPerText: perText, updatedAt: new Date() });
      onOpenChange(false);
      onSaved();
    } catch (error) {
      console.error("Per text error:", error);
      toast({ title: "Fout bij opslaan", variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Aantal vergelijkingen</DialogTitle>
          <DialogDescription>De keuzes die al gemaakt zijn, blijven meetellen. Het aantal hieronder is het totaal voor de hele opdracht.</DialogDescription>
        </DialogHeader>
        {texts >= 2
          ? <PerTextChoice texts={texts} value={perText} onChange={setPerText} graded={graded} reached={average(counts)} grouped={!graded && older === null} />
          : <p>Voeg eerst minstens twee teksten toe.</p>}
        {done > 0 && (
          <p role="status">
            <strong>{left > 0 ? `Nog ca. ${left} te gaan.` : "Hiervoor is al genoeg vergeleken."}</strong> Er {done === 1 ? "is al 1 keuze" : `zijn al ${done} keuzes`} gemaakt.
            {left > 0 && done + left > workload(texts, perText).total && " Samen is dat meer dan hierboven staat, want dat aantal geldt als je nu zou beginnen."}
          </p>
        )}
        {older !== null && perText !== older && (
          <p role="status" className="font-medium">
            Let op: deze opdracht toont nu altijd cijfers. Na deze wijziging zie je cijfers en vaste cijfers pas vanaf gemiddeld {GRADES_FROM} vergelijkingen per tekst.
          </p>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuleren</Button>
          <Button onClick={save} disabled={texts < 2}>Opslaan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
