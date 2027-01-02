// src/components/results/AnchorInfoCard.tsx
import { AlertTriangle, Anchor, X } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { Anchor as AnchorType, GradeBand } from "@/lib/db";
import { hasResult, type ExportData } from "@/lib/export";
import { findAnchorConflict, findFlatAnchors } from "@/lib/anchor-grading";
import { studentLabel } from "@/lib/known-names";

interface AnchorInfoCardProps {
  anchors: AnchorType[];
  results: ExportData[];
  band?: GradeBand;
  onClearAll: () => void;
}

export function AnchorInfoCard({ anchors, results: all, band, onClearAll }: AnchorInfoCardProps) {
  if (anchors.length === 0) return null;
  const results = all.filter(hasResult);
  const waiting = all.filter(r => !hasResult(r) && anchors.some(a => a.textId === r.textId));
  const active = anchors.length - waiting.length;
  const conflict = findAnchorConflict(results, anchors, band);
  // Met een bandbreedte krijgt elke vastgezette tekst precies zijn cijfer, behalve als twee op dezelfde plek een ander cijfer kregen
  const fixed = results.flatMap(r => anchors.filter(a => a.textId === r.textId).map(a => ({ rank: r.rank, grade: a.grade })));
  const samePlace = band && fixed.some(x => fixed.some(y => x.rank === y.rank && x.grade !== y.grade));
  const flat = findFlatAnchors(results, anchors, band);

  return (
    <Card className="bg-card">
      <CardContent className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-1 min-w-60 items-start gap-3">
            <Anchor className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
            <div>
              <h2 className="font-semibold mb-1">Je hebt cijfers vastgezet</h2>
              <p className="text-sm text-muted-foreground">
                {active === 0 ? "" : active === 1
                  ? "Eén tekst heeft een vast cijfer (ijkpunt). De app past de andere cijfers daarop aan."
                  : band ? `${active} teksten hebben een vast cijfer (ijkpunt). De app past de andere cijfers daarop aan.`
                  : `${active} teksten hebben een vast cijfer (ijkpunt). De app zoekt cijfers die daar samen zo goed mogelijk bij passen. Ook een vastgezet cijfer kan daardoor iets anders uitvallen.`}{" "}
                {samePlace && "Vastgezette teksten op dezelfde plek in de rangorde krijgen samen het midden van hun cijfers. "}
                {active > 0 && <>Gebruik de kolom <strong>Geijkt cijfer</strong>.</>}
                {waiting.length > 0 && ` Het vaste cijfer van ${waiting.map(studentLabel).join(", ")} telt pas mee als die tekst vaker is vergeleken.`}
              </p>
              {(conflict || flat) && (
                <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-destructive p-3 text-sm">
                  <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
                  {conflict ? <span>
                    <strong>{conflict.reversed ? "De geijkte cijfers staan omgekeerd." : "Vaste cijfers gaan tegen de rangorde in."}</strong>{" "}
                    {studentLabel(conflict.worse)} staat lager in de rangorde dan {studentLabel(conflict.better)}, maar kreeg een hoger vast cijfer.
                    {conflict.reversed && " Daardoor krijgen de zwakste teksten nu de hoogste cijfers."}
                    {band && " De app houdt nu het midden van die cijfers aan."}{" "}
                    Pas een van de vaste cijfers aan of vergelijk deze teksten nog eens.
                  </span> : flat && <span>
                    <strong>Iedereen krijgt hetzelfde geijkte cijfer.</strong>{" "}
                    {flat.sameRank
                      ? "De teksten die je vastzette, staan op dezelfde plek in de rangorde. Zet ook een tekst vast die hoger of lager staat, of vergelijk deze teksten verder."
                      : "De vaste cijfers laten geen verschil zien tussen hogere en lagere teksten. Geef de hogere tekst een hoger vast cijfer dan de lagere."}
                  </span>}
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
