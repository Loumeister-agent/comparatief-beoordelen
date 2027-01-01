// src/components/results/FeedbackDialog.tsx
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Download } from "lucide-react";
import type { ExportData } from "@/lib/export";
import { byName, fileNameOf } from "@/lib/utils";

interface FeedbackDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExport: (showGrades: boolean) => void;
  withGrades: boolean; // na een eerste ronde zijn er nog geen cijfers
  results: ExportData[];
  onOwnJudgements?: () => void; // alleen als deze docent zelf oordelen gaf
}

export function FeedbackDialog({ open, onOpenChange, onExport, withGrades, results, onOwnJudgements }: FeedbackDialogProps) {
  const [showGrades, setShowGrades] = useState(false);
  const missing = byName(results.filter((r) => !r.comments));
  const none = missing.length === results.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Leerlingfeedback</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Download één PDF met per leerling een blad. Daarop staan de opmerkingen die tijdens het vergelijken zijn getypt, en schrijflijnen voor "Mijn volgende stap".
          </p>
          {missing.length > 0 && (
            <div className="rounded-lg border p-3 text-sm space-y-2">
              <p>
                <strong>{none ? "Er zijn nog geen opmerkingen." : `Nog geen opmerking bij ${missing.length} ${missing.length === 1 ? "leerling" : "leerlingen"}.`}</strong>
                {!none && (missing.length === 1 ? " Die krijgt geen blad." : " Die krijgen geen blad.")}
              </p>
              {!none && (
                <ul className="max-h-36 overflow-y-auto space-y-0.5" tabIndex={0} aria-label="Leerlingen zonder opmerking">
                  {missing.map((r) => (
                    <li key={r.textId} className="[overflow-wrap:anywhere]">
                      {r.anonymizedName}{fileNameOf(r) && <span className="text-muted-foreground"> {fileNameOf(r)}</span>}
                    </li>
                  ))}
                </ul>
              )}
              {onOwnJudgements && (
                <p>
                  Alsnog een opmerking typen? Open <button type="button" className="underline underline-offset-2 font-medium" onClick={onOwnJudgements}>Mijn oordelen</button>, klik bij een paar op "Herzie" en maak dezelfde keuze met je opmerking erbij.
                </p>
              )}
            </div>
          )}
          {withGrades && <div className="flex items-center gap-2">
            <Checkbox
              id="feedback-grades"
              checked={showGrades}
              onCheckedChange={(checked) => setShowGrades(checked === true)}
            />
            <Label htmlFor="feedback-grades" className="text-sm cursor-pointer">
              Zet cijfer en label erbij
            </Label>
          </div>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Annuleren
            </Button>
            <Button disabled={none} onClick={() => {
              onExport(showGrades);
              onOpenChange(false);
            }}>
              <Download className="w-4 h-4 mr-2" />
              Download PDF
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
