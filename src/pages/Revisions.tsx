// Oud en nieuw: per leerling twee versies naast elkaar, zonder te zeggen welke de nieuwe is. Raakt de uitslag van de opdracht niet.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Download, FilePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { HeaderNav } from "@/components/HeaderNav";
import { Krul } from "@/components/Krul";
import { ChoiceButtons } from "@/components/compare/ChoiceButtons";
import { RaterPrompt } from "@/components/compare/RaterPrompt";
import { hasBody } from "@/components/compare/TextCard";
import { TextPair } from "@/components/compare/TextPair";
import { useAssignmentData } from "@/hooks/use-assignment-data";
import { useRaterIdentification } from "@/hooks/use-compare-data";
import { useToast } from "@/hooks/use-toast";
import { BACKUP_TOAST, saveToFile } from "@/lib/backup";
import { db, type RevisionChoice, type Text } from "@/lib/db";
import type { Side } from "@/lib/display-order";
import { knownNames } from "@/lib/known-names";
import { isReceived } from "@/lib/received";
import { blindPair, choiceOf, saveRevisionChoice } from "@/lib/revision";
import { byName, fileNameOf } from "@/lib/utils";

const COLUMNS: { better: RevisionChoice["better"]; head: string; text: string }[] = [
  { better: "old", head: "Oud", text: "oude versie" },
  { better: "equal", head: "Gelijk", text: "gelijkwaardig" },
  { better: "new", head: "Nieuw", text: "nieuwe versie" },
];

const Revisions = () => {
  const { assignmentId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { data, loading, reload } = useAssignmentData(assignmentId);
  const rater = useRaterIdentification(Number(assignmentId) || undefined);
  const { raterName, raterId, showRaterPrompt } = rater;

  const [queue, setQueue] = useState<number[]>(); // wat er bij het openen nog te kiezen was
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);

  const texts = useMemo(() => byName(data?.texts ?? []), [data]);
  const revised = texts.filter((t) => t.revision);
  useEffect(() => {
    if (data && !queue && !showRaterPrompt) setQueue(texts.filter((t) => t.revision && !choiceOf(t, raterId)).map((t) => t.id!));
  }, [data, queue, texts, raterId, showRaterPrompt]);

  const names = useMemo(() => knownNames(data?.texts ?? [], data?.assignment.names), [data]);
  const current = texts.find((t) => t.id === queue?.[index] && t.revision);
  const pair = useMemo(() => current && blindPair(current, raterId), [current, raterId]);

  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!queue?.length) return;
    headingRef.current?.focus();
    window.scrollTo(0, 0);
  }, [index, queue]);

  const choose = useCallback(async (side: Side) => {
    if (!current || !pair || saving) return;
    setSaving(true);
    try {
      const better = side === "equal" ? "equal" : (side === "left") === pair.leftIsOld ? "old" : "new";
      await saveRevisionChoice(current.id!, { raterId, raterName: raterName || undefined, better, at: Date.now() });
      await reload();
      setIndex((i) => i + 1);
    } catch (error) {
      console.error("Save revision choice error:", error);
      toast({ title: "Fout bij opslaan", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }, [current, pair, saving, raterId, raterName, reload, toast]);

  // Zonder naam herkent de app eerdere keuzes niet, bijvoorbeeld na het terugzetten van een back-up
  if (data && showRaterPrompt) return <RaterPrompt title={data.assignment.title} received={isReceived(data.assignment.id!)} rater={rater} />;

  if (loading || !data || !queue) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Laden...</p>
      </div>
    );
  }

  const toResults = () => navigate(`/results/${data.assignment.id}`);
  const add = () => navigate(`/upload/${data.assignment.id}?nieuw`);
  const canAdd = texts.some((t) => hasBody(t) && !t.revision);

  const remove = async (text: Text, question: string) => {
    if (!confirm(question)) return;
    try {
      await db.texts.update(text.id!, { revision: undefined, revisionRemoved: text.revision!.at });
      setQueue(queue.filter((id) => id !== text.id));
      await reload();
    } catch (error) {
      console.error("Remove revision error:", error);
      toast({ title: "Fout bij verwijderen", variant: "destructive" });
    }
  };

  const backup = async () => {
    try {
      await saveToFile(data.assignment.id!);
      toast(BACKUP_TOAST);
    } catch (error) {
      console.error("Backup error:", error);
      toast({ title: "Back-up maken mislukt", variant: "destructive" });
    }
  };

  const addButton = (variant: "default" | "outline") => (
    <Button variant={variant} onClick={add}>
      <FilePlus className="w-4 h-4" />
      {revised.length ? "Meer nieuwe versies" : "Kies nieuwe versies"}
    </Button>
  );

  const start = (
    <div className="max-w-2xl mx-auto p-4 sm:p-8">
      <Card>
        <CardContent className="p-5 sm:p-10 space-y-5">
          <h2 className="text-2xl font-extrabold leading-tight">Is de herschreven tekst beter?</h2>
          <p>Kies de nieuwe versies. Je krijgt per leerling oud en nieuw naast elkaar, zonder te zien welke de nieuwe is. Dat is één keuze per leerling.</p>
          <p className="text-muted-foreground">De uitslag van de opdracht verandert niet.</p>
          {canAdd ? addButton("default") : <p className="font-medium">Dit kan alleen met teksten die in de app staan, niet met teksten op papier.</p>}
        </CardContent>
      </Card>
    </div>
  );

  const last = (
    <div className="max-w-2xl mx-auto p-4 sm:p-8">
      <Card className="relative">
        <Krul draw className="absolute right-6 top-6 h-16" />
        <CardContent className="p-5 sm:p-10 space-y-5">
          <h2 ref={headingRef} tabIndex={-1} className="pr-16 text-2xl font-extrabold leading-tight outline-none">Dat was de laatste</h2>
          <p className="pr-16">Hierna zie je welke versies nieuw waren.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => { setQueue([]); setIndex(0); }}>Bekijk uitkomst</Button>
            <Button variant="ghost" onClick={() => setIndex(index - 1)}>Vorige</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const raters = new Set(revised.flatMap((t) => t.revision!.choices.map((c) => c.raterId)));
  const outcome = (
    <div className="max-w-3xl mx-auto p-3 pb-12 sm:p-6 space-y-5">
      <div>
        <h2 className="text-2xl font-extrabold leading-tight">Welke versie was beter?</h2>
        <p className="mt-1 max-w-prose">Een voorkeur per leerling, geen bewijs van vooruitgang. De uitslag van de opdracht is niet veranderd.</p>
      </div>
      <Card>
        <CardContent className="p-3 sm:p-6">
          <table className="w-full table-fixed">
            <thead>
              <tr className="border-b text-left">
                <th className="py-2 font-semibold">Tekst</th>
                {COLUMNS.map((c) => <th key={c.better} className="w-[3.25rem] sm:w-28 py-2 text-center font-semibold">{c.head}</th>)}
                <th className="w-10"><span className="sr-only">Weghalen</span></th>
              </tr>
            </thead>
            <tbody>
              {revised.map((t) => (
                <tr key={t.id} className="border-b last:border-0">
                  <th scope="row" className="py-2 pr-2 text-left font-medium [overflow-wrap:anywhere]">
                    {t.anonymizedName}
                    {fileNameOf(t) && <span className="block text-xs font-normal text-muted-foreground">{fileNameOf(t)}</span>}
                  </th>
                  {COLUMNS.map((c) => {
                    const chose = t.revision!.choices.filter((x) => x.better === c.better);
                    return (
                      <td key={c.better} className="h-14 px-1 text-center text-sm [overflow-wrap:anywhere]">
                        {chose.length > 0 && <Krul className="inline h-7" />}
                        <span className={raters.size > 1 ? "block" : "sr-only"}>{raters.size > 1 ? chose.map((x) => x.raterName || "Onbekend").join(", ") : chose.length > 0 && c.text}</span>
                      </td>
                    );
                  })}
                  <td>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground"
                      onClick={() => remove(t, `Nieuwe versie van ${t.anonymizedName} weghalen? De keuze verdwijnt ook. De eerste tekst en de uitslag blijven staan.`)}
                      aria-label={`Nieuwe versie van ${t.anonymizedName} weghalen`}
                      title="Nieuwe versie weghalen"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <div className="flex flex-wrap gap-2">
        <Button onClick={toResults}>Terug naar resultaten</Button>
        {canAdd && addButton("outline")}
        <Button variant="outline" onClick={backup}>
          <Download className="w-4 h-4" />
          Maak back-up
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="ghost" size="icon" onClick={toResults} aria-label="Terug naar resultaten" title="Terug naar resultaten">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold leading-tight line-clamp-2 [overflow-wrap:anywhere]">{data.assignment.title}</h1>
            <p className="text-sm text-muted-foreground">Oud en nieuw{pair && ` • ${index + 1} van ${queue.length}`}</p>
          </div>
        </div>
        <HeaderNav />
      </div>

      {current && pair ? (
        <div className={`${pair.left.pages || pair.right.pages ? "max-w-[100rem]" : "max-w-6xl"} mx-auto p-3 pb-28 sm:px-6 sm:py-5`}>
          {data.assignment.leerdoel && (
            <div className="mb-4 text-center max-w-prose mx-auto">
              <span className="font-medium">Leerdoel: </span>
              {data.assignment.leerdoel}
            </div>
          )}
          <div className="sm:sticky sm:top-0 z-10 bg-desk pb-4 pt-1">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 mb-3">
              <div>
                <h2 ref={headingRef} tabIndex={-1} className="text-xl sm:text-2xl font-extrabold leading-tight outline-none">Welke versie is beter?</h2>
                <p className="text-sm text-muted-foreground">Welke de nieuwe is, zie je na de laatste keuze.</p>
              </div>
              <div className="flex gap-1 max-sm:-ml-4">
                {index > 0 && <Button variant="ghost" onClick={() => setIndex(index - 1)} disabled={saving}>Vorige</Button>}
                <Button
                  variant="ghost"
                  disabled={saving}
                  onClick={() => remove(current, "Zijn deze twee teksten niet van dezelfde leerling? Dan haalt de app de nieuwe versie weg. Je kunt haar daarna bij de goede leerling toevoegen.")}
                >
                  Hoort niet bij elkaar
                </Button>
              </div>
            </div>
            <div className="max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:bg-desk max-sm:p-3">
              <ChoiceButtons left={pair.left} right={pair.right} onChoose={choose} disabled={saving} />
            </div>
          </div>
          <TextPair key={current.id} left={pair.left} right={pair.right} names={names} className="max-sm:h-[calc(100svh-20rem)]" />
        </div>
      ) : revised.length === 0 ? start : queue.length > 0 ? last : outcome}
    </div>
  );
};

export default Revisions;
