import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PerTextChoice } from "@/components/PerTextChoice";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/db";
import { GRADES_FROM, perTextOf } from "@/lib/per-text";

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
  const [perText, setPerText] = useState(GRADES_FROM);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      const current = perTextOf(await db.assignments.get(assignmentId));
      setPerText(forGrades ? Math.max(GRADES_FROM, current) : current);
      setTexts(await db.texts.where("assignmentId").equals(assignmentId).count());
    })();
  }, [open, assignmentId, forGrades]);

  const save = async () => {
    try {
      await db.assignments.update(assignmentId, { comparisonsPerText: perText, updatedAt: new Date() });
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
          ? <PerTextChoice texts={texts} value={perText} onChange={setPerText} />
          : <p>Voeg eerst minstens twee teksten toe.</p>}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuleren</Button>
          <Button onClick={save} disabled={texts < 2}>Opslaan</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
