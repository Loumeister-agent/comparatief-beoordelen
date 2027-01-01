// src/components/results/FeedbackDialog.tsx
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Download } from "lucide-react";
import { classmateRemarks } from "@/lib/class-picture";
import type { ExportData } from "@/lib/export";
import { byName, fileNameOf } from "@/lib/utils";

interface FeedbackDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExport: (showGrades: boolean) => void;
  withGrades: boolean; // na een eerste ronde zijn er nog geen cijfers
  results: ExportData[];
  feedback: Map<number, { text: string }[]>;
  names: Set<string>; // bekende namen van leerlingen
  onOwnJudgements?: () => void; // alleen als deze docent zelf oordelen gaf
}

export function FeedbackDialog({ open, onOpenChange, onExport, withGrades, results, feedback, names, onOwnJudgements }: FeedbackDialogProps) {
  const [showGrades, setShowGrades] = useState(false);
  const missing = byName(results.filter((r) => !r.comments));
  const none = missing.length === results.length;
  const mentions = classmateRemarks(byName(results), feedback, names);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Leerlingfeedback</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <DialogDescription>
            Download één PDF met per leerling een blad. Daarop staan de opmerkingen die tijdens het vergelijken zijn getypt, en schrijflijnen voor "Mijn volgende stap".
          </DialogDescription>
          {mentions.length > 0 && (
            <div className="rounded-lg border border-destructive p-3 text-sm space-y-2">
              <p className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                <span>
                  <strong>{mentions.length === 1 ? "In één opmerking lijkt" : `In ${mentions.length} opmerkingen lijkt`} een klasgenoot te staan.</strong> Zo komt het op het blad:
                </span>
              </p>
              <ul className="max-h-36 overflow-y-auto space-y-1" tabIndex={0} aria-label="Opmerkingen met een klasgenoot">
                {mentions.map(({ student, text }) => (
                  <li key={`${student.textId} ${text}`} className="[overflow-wrap:anywhere]">
                    <span className="text-muted-foreground">{student.anonymizedName} {fileNameOf(student)}:</span> {text}
                  </li>
                ))}
              </ul>
            </div>
          )}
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
            </div>
          )}
          {onOwnJudgements && (missing.length > 0 || mentions.length > 0) && (
            <p className="text-sm">
              Een opmerking typen of aanpassen? Open <button type="button" className="underline underline-offset-2 font-medium" onClick={onOwnJudgements}>Mijn oordelen</button>, klik bij een paar op "Herzie" en maak dezelfde keuze met de nieuwe opmerking erbij.
            </p>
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
