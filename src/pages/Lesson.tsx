// Voorbereiding van het bord: de docent kiest een lespunt, een vraag en twee of drie teksten. Alles mag leeg blijven.
import { useMemo, useState } from "react";
import { useLocation, useNavigate, useNavigationType, useParams } from "react-router-dom";
import { ArrowLeft, Presentation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { HeaderNav } from "@/components/HeaderNav";
import { hasBody, TextBody } from "@/components/compare/TextCard";
import { useAssignmentData, type AssignmentData } from "@/hooks/use-assignment-data";
import { EmptyBoard } from "@/pages/Board";
import { boardNames, coverOnBoard, forBoard, LETTERS, MAX_ON_BOARD, openBoard, readBoard, setBoardOpen, shuffle } from "@/lib/board";
import { byName } from "@/lib/utils";

const defaultQuestion = (texts: number) => texts ? "Wat werkt hier, en waarom?" : "Waar zie je dit in je eigen tekst?";

const Lesson = () => {
  const { assignmentId } = useParams();
  const { pathname } = useLocation();
  const [fromBoard, setFromBoard] = useState(() => { const b = readBoard(); return !!b?.open && b.from === pathname; });
  return fromBoard ? (
    <EmptyBoard
      text="Zet eerst de beamer uit of op pauze: op de volgende pagina kunnen namen staan."
      action="Terug naar je voorbereiding"
      onLeave={() => { setBoardOpen(false); setFromBoard(false); }}
    />
  ) : <FromAssignment assignmentId={assignmentId} />;
};

function FromAssignment({ assignmentId }: { assignmentId?: string }) {
  const { data } = useAssignmentData(assignmentId, { skipEffective: true });
  return data ? <Prepare data={data} /> : (
    <div className="min-h-screen flex items-center justify-center">
      <p className="text-muted-foreground">Laden...</p>
    </div>
  );
}

function Prepare({ data: { assignment, texts, meta } }: { data: AssignmentData }) {
  const navigate = useNavigate();
  const from = useLocation().pathname;
  const returning = useNavigationType() === "POP"; // van het bord of na verversen; wie uit het klasbeeld komt, begint opnieuw
  const [earlier] = useState(() => { const b = readBoard(); return returning && b?.from === from ? b : null; });
  const names = useMemo(() => boardNames(texts, assignment.names), [texts, assignment.names]);
  const readable = useMemo(() => byName(texts.filter(hasBody)), [texts]);

  const [point, setPoint] = useState((earlier?.saved === meta.lessonPoint ? earlier?.point : undefined) ?? (meta.lessonPointEdited ? meta.lessonPoint! : coverOnBoard(meta.lessonPoint ?? "", names)));
  const [chosen, setChosen] = useState<number[]>(() => earlier?.textIds.filter((id) => readable.some((t) => t.id === id)) ?? []);
  const [ownQuestion, setQuestion] = useState(earlier?.question === defaultQuestion(earlier?.textIds.length ?? 0) ? undefined : earlier?.question);
  const question = ownQuestion ?? defaultQuestion(chosen.length);

  // Niet de volgorde van aanklikken: wie eerst de sterkste kiest, zou die anders als A op het bord zetten
  const toggle = (id: number) => setChosen(chosen.includes(id) ? chosen.filter((c) => c !== id) : shuffle([...chosen, id]));
  const nothing = !point.trim() && chosen.length === 0;
  const named = coverOnBoard(point, names) !== point || coverOnBoard(question, names) !== question;

  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="ghost" size="icon" onClick={() => navigate(`/klasbeeld/${assignment.id}`)} aria-label="Terug naar klasbeeld" title="Terug naar klasbeeld">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold leading-tight line-clamp-2 [overflow-wrap:anywhere]">{assignment.title}</h1>
            <p className="text-sm text-muted-foreground">Laat zien in de klas</p>
          </div>
        </div>
        <HeaderNav />
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-3 pb-12 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-prose space-y-1">
            <h2 className="text-3xl font-extrabold leading-tight">Wat komt er op het bord?</h2>
            <p className="text-muted-foreground">Alleen wat je hier kiest, zonder namen, cijfers of groepen.</p>
          </div>
          <Button
            size="lg"
            className="max-sm:w-full"
            disabled={nothing}
            onClick={() => openBoard({ from, saved: meta.lessonPoint, point: coverOnBoard(point.trim(), names), question: coverOnBoard(question.trim(), names), assignmentId: assignment.id, textIds: chosen }, navigate)}
          >
            <Presentation className="w-5 h-5" />
            Toon op het bord
          </Button>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[2fr_3fr]">
          <div className="min-w-0 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="bord-lespunt">Lespunt (mag leeg blijven)</Label>
              <Input id="bord-lespunt" value={point} onChange={(e) => setPoint(e.target.value)} maxLength={200} placeholder="Bijvoorbeeld: leg elk argument uit" />
              {point && !meta.lessonPointEdited && point === coverOnBoard(meta.lessonPoint ?? "", names) && (
                <p className="text-sm text-muted-foreground">Dit is letterlijk een opmerking bij een tekst. Zeg het liever in je eigen woorden.</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bord-vraag">Vraag aan de klas</Label>
              <Input id="bord-vraag" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} />
            </div>
            {named && <p role="status" className="text-sm font-semibold">Let op: hierin lijkt een leerling te staan. Op het bord komt daar [naam] of [tekst]. Pas de zin liever aan.</p>}

            {readable.length === 0 ? (
              <p className="text-muted-foreground">Deze teksten staan op papier. Op het bord zet je daarom alleen het lespunt en de vraag.</p>
            ) : (
              <fieldset className="min-w-0 space-y-2">
                <legend className="font-semibold">Teksten om samen te lezen: geen, of hooguit drie</legend>
                <ul className="max-h-80 overflow-y-auto rounded-lg border bg-card divide-y">
                  {readable.map((t) => {
                    const on = chosen.includes(t.id!);
                    return (
                      <li key={t.id}>
                        <label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-muted/50 has-[:disabled]:cursor-default has-[:disabled]:opacity-60">
                          <Checkbox checked={on} disabled={!on && chosen.length >= MAX_ON_BOARD} onCheckedChange={() => toggle(t.id!)} className="mt-1" />
                          <span className="min-w-0">
                            <span className="font-medium [overflow-wrap:anywhere]">{t.anonymizedName}</span>
                            <span className="block truncate text-sm text-muted-foreground">{t.pages?.length ? "Handgeschreven" : t.content}</span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            )}
          </div>

          {chosen.length > 0 && (
            <section aria-label="Voorbeeld van het bord" className="min-w-0 space-y-3">
              <p className="max-w-prose">
                <strong>Lees ze eerst na.</strong> Namen die de app kent, zijn afgedekt. Andere namen, namen op een foto en een naam zonder hoofdletter die ook een gewoon woord is, kunnen blijven staan.
                Klasgenoten kunnen werk ook herkennen aan het onderwerp, de stijl of het handschrift. Kies liever werk uit een andere klas, of vraag het de leerling eerst.
              </p>
              {chosen.map((id, i) => {
                const text = readable.find((t) => t.id === id)!;
                return (
                  <article key={id} className="rounded-lg border bg-card p-4 sm:px-6">
                    <h3 className="mb-2 [overflow-wrap:anywhere]"><strong className="text-xl">{LETTERS[i]}</strong> <span className="text-sm text-muted-foreground">({text.anonymizedName}, niet op het bord)</span></h3>
                    <div className="max-h-72 overflow-y-auto more-below" tabIndex={0} aria-label={`Tekst ${LETTERS[i]}`} role="region">
                      <TextBody text={{ ...forBoard(text, names), anonymizedName: `Tekst ${LETTERS[i]}` }} />
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

export default Lesson;
