// src/pages/Discuss.tsx
// Meningsverschillen één voor één bespreken: eerst zelf kiezen, dan zien wie wat koos, dan het eindoordeel bewaren.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { HeaderNav } from "@/components/HeaderNav";
import { ChoiceButtons } from "@/components/compare/ChoiceButtons";
import { TextPair } from "@/components/compare/TextPair";
import { useAssignmentData } from "@/hooks/use-assignment-data";
import { useRaterIdentification } from "@/hooks/use-compare-data";
import { useToast } from "@/hooks/use-toast";
import { db } from "@/lib/db";
import { knownNames } from "@/lib/known-names";
import { displayOrder, winnerForSide, type Side } from "@/lib/display-order";
import { choiceName, findDisagreements } from "@/lib/rater-analysis";
import { pairKey } from "@/lib/utils";

const Discuss = () => {
  const { assignmentId } = useParams();
  const [searchParams] = useSearchParams();
  const pair = searchParams.get("pair"); // één paar opnieuw; anders alles wat nog open staat
  const navigate = useNavigate();
  const { toast } = useToast();
  const { raterName, raterId } = useRaterIdentification(Number(assignmentId) || undefined);
  const { data, loading } = useAssignmentData(assignmentId);

  const [index, setIndex] = useState(0);
  const [side, setSide] = useState<Side>();
  const [saving, setSaving] = useState(false);

  const queue = useMemo(() => {
    if (!data) return [];
    return findDisagreements(data.allJudgements, data.texts)
      .filter(d => pair ? pairKey(d.textAId, d.textBId) === pair : !d.finalWinner);
  }, [data, pair]);

  const names = useMemo(() => knownNames(data?.texts ?? [], data?.assignment.names), [data]);

  const choose = useCallback((s: Side) => { if (!saving) setSide(s); }, [saving]);

  // Een nieuw paar begint bovenaan, ook voor toetsenbord en schermlezer
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
    window.scrollTo(0, 0);
  }, [index]);

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Laden...</p>
      </div>
    );
  }

  const toResults = () => navigate(`/results/${data.assignment.id}`);
  const current = queue[index];
  const textA = data.texts.find(t => t.id === current?.textAId);
  const textB = data.texts.find(t => t.id === current?.textBId);
  const order = textA && textB && displayOrder(textA, textB, raterId);

  const next = () => {
    setSide(undefined);
    if (index < queue.length - 1) setIndex(index + 1);
    else toResults();
  };

  const save = async () => {
    if (!side || !order || saving) return;
    setSaving(true);
    try {
      await db.judgements.add({
        assignmentId: data.assignment.id!,
        textAId: current.textAId,
        textBId: current.textBId,
        winner: winnerForSide(side, order.leftIsA),
        createdAt: new Date(),
        raterId,
        raterName: raterName || undefined,
        source: "human",
        isFinal: true,
        pairKey: pairKey(current.textAId, current.textBId),
      });
      toast({ title: "Eindoordeel bewaard" });
      next();
    } catch (error) {
      console.error("Save final judgement error:", error);
      toast({ title: "Fout bij opslaan", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen">
      <div>
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Button variant="ghost" size="icon" onClick={toResults} aria-label="Terug naar resultaten" title="Terug naar resultaten">
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold leading-tight line-clamp-2 [overflow-wrap:anywhere]">{data.assignment.title}</h1>
              <p className="text-sm text-muted-foreground">
                Meningsverschillen bespreken{queue.length > 1 && ` • ${index + 1} van ${queue.length}`}
              </p>
            </div>
          </div>
          <HeaderNav />
        </div>
      </div>

      {!order ? (
        <div className="max-w-3xl mx-auto p-8 space-y-4">
          <p className="text-2xl font-extrabold">Er is niets meer te bespreken</p>
          <Button onClick={toResults}>Bekijk resultaten</Button>
        </div>
      ) : (
        <div className={`${order.left.pages || order.right.pages ? "max-w-[100rem]" : "max-w-6xl"} mx-auto p-3 pb-28 sm:px-6 sm:py-5`}>
          {data.assignment.leerdoel && (
            <div className="mb-4 text-center max-w-prose mx-auto">
              <span className="font-medium">Leerdoel: </span>
              {data.assignment.leerdoel}
            </div>
          )}

          <div className="sm:sticky sm:top-0 z-10 bg-desk pb-4 pt-1">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <h2 ref={headingRef} tabIndex={-1} className="text-xl sm:text-2xl font-extrabold leading-tight outline-none">
                  {side ? "Wat is jullie eindoordeel?" : "Welke tekst is beter?"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {side
                    ? "Bespreek het verschil. Je kunt je keuze nog aanpassen."
                    : "Kies eerst zelf. Daarna zie je wat iedereen koos."}
                </p>
              </div>
              <Button variant="ghost" onClick={next} disabled={saving}>Sla over</Button>
            </div>
            <div className="max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:bg-desk max-sm:p-3">
              <ChoiceButtons left={order.left} right={order.right} onChoose={choose} disabled={saving} selected={side} />
            </div>
            <div role="status">
              {side && (
                <Card className="mt-4">
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-4">
                    <ul className="flex flex-wrap gap-x-6 gap-y-1">
                      {current.finalWinner && (
                        <li>Eindoordeel tot nu toe: <strong>{choiceName(current, current.finalWinner)}</strong></li>
                      )}
                      {current.raterVotes.map((v, i) => (
                        <li key={i}>{v.raterName}: <strong>{choiceName(current, v.winner)}</strong></li>
                      ))}
                    </ul>
                    <Button onClick={save} disabled={saving}>Bewaar eindoordeel</Button>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>

          <TextPair left={order.left} right={order.right} chosen={side} names={names} />
        </div>
      )}
    </div>
  );
};

export default Discuss;
