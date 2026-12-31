// src/components/results/AnchorInfoCard.tsx
import { Anchor, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Anchor as AnchorType } from "@/lib/db";
import { ANCHOR_CONFLICT_TEXT, type anchorConflict } from "@/lib/anchor-grading";

interface AnchorInfoCardProps {
  anchors: AnchorType[];
  conflict: ReturnType<typeof anchorConflict>;
  onClearAll: () => void;
}

export function AnchorInfoCard({ anchors, conflict, onClearAll }: AnchorInfoCardProps) {
  if (anchors.length === 0) return null;

  return (
    <Card className="bg-card">
      <CardContent className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-1 min-w-60 items-start gap-3">
            <Anchor className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
            <div>
              <h2 className="font-semibold mb-1">Je hebt cijfers vastgezet</h2>
              <p className="text-sm text-muted-foreground">
                {anchors.length === 1
                  ? "Eén tekst heeft een vast cijfer (ijkpunt). De app past de andere cijfers daarop aan."
                  : `${anchors.length} teksten hebben een vast cijfer (ijkpunt). De app zoekt cijfers die daar samen zo goed mogelijk bij passen. Ook een vastgezet cijfer kan daardoor iets anders uitvallen.`}{" "}
                Gebruik de kolom <strong>Geijkt cijfer</strong>.
              </p>
              {conflict && (
                <p role="alert" className="mt-3 rounded-lg border-2 border-destructive p-3 text-sm">
                  <strong>Let op.</strong> {ANCHOR_CONFLICT_TEXT[conflict]}
                </p>
              )}
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={onClearAll} className="text-muted-foreground hover:text-destructive dark:hover:text-red-400 no-print">
            <X className="w-4 h-4 mr-1" />
            Vaste cijfers wissen
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
