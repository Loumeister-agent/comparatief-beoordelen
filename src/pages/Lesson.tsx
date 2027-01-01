// Voorbereiding van het bord: de docent kiest een lespunt, een vraag en twee of drie teksten. Alles mag leeg blijven.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useNavigationType, useParams } from "react-router-dom";
import { ArrowLeft, BookmarkPlus, Presentation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ExampleDialog } from "@/components/ExampleDialog";
import { HeaderNav } from "@/components/HeaderNav";
import { hasBody, TextBody } from "@/components/compare/TextCard";
import { useAssignmentData, type AssignmentData } from "@/hooks/use-assignment-data";
import { useToast } from "@/hooks/use-toast";
import { boardNames, coverOnBoard, forBoard, LETTERS, MAX_ON_BOARD, openBoard, readBoard, refTo, shuffle, type BoardText } from "@/lib/board";
import { saveAssignmentMeta } from "@/lib/assignment-meta";
import type { Example } from "@/lib/db";
import { getExamples } from "@/lib/examples";
import { PRACTICE_TEXTS } from "@/lib/practice";
import { byName } from "@/lib/utils";

// Vraagt bij meer teksten naar de overeenkomst: wie die zelf zoekt en daarna pas het principe hoort, leert meer (Alfieri e.a. 2013)
const defaultQuestion = (texts: number) => ["Waar zie je dit in je eigen tekst?", "Wat werkt hier, en waarom?",
  "Wat hebben A en B gemeen? Let op hoe ze zijn geschreven.", "Wat hebben A, B en C gemeen? Let op hoe ze zijn geschreven."][texts];

const Loading = () => (
  <div className="min-h-screen flex items-center justify-center">
    <p className="text-muted-foreground">Laden...</p>
  </div>
);

/** /les/:assignmentId vanuit het klasbeeld, /les vanuit de voorbeeldmap */
const Lesson = () => {
  const { assignmentId } = useParams();
  return assignmentId ? <FromAssignment key={assignmentId} id={assignmentId} /> : <Prepare />;
};

function FromAssignment({ id }: { id: string }) {
  const { data } = useAssignmentData(id, { skipEffective: true });
  return data ? <Prepare data={data} /> : <Loading />;
}

function Prepare({ data }: { data?: AssignmentData }) {
  const { toast } = useToast();
  const [examples, setExamples] = useState<Example[]>();
  const load = useCallback(() => getExamples().then(setExamples, (error) => {
    console.error("Examples error:", error);
    toast({ title: "Je voorbeeldmap is niet te lezen", variant: "destructive" });
    setExamples([]);
  }), [toast]);
  useEffect(() => { void load(); }, [load]);
  return examples ? <Form data={data} examples={examples} onSaved={load} /> : <Loading />;
}

interface Item { ref: string; name: string; text: BoardText; student?: BoardText }

function Form({ data, examples, onSaved }: { data?: AssignmentData; examples: Example[]; onSaved: () => void }) {
  const { assignment, meta } = data ?? {};
  const navigate = useNavigate();
  const from = useLocation().pathname;
  const returning = useNavigationType() === "POP"; // van het bord of na verversen; wie uit het klasbeeld komt, begint opnieuw
  const [earlier] = useState(() => { const b = readBoard(); return returning && b?.from === from ? b : null; });
  const names = useMemo(() => boardNames(data?.texts ?? [], data?.assignment.names), [data]);
  const own = useMemo<Item[]>(() => byName((data?.texts ?? []).filter(hasBody))
    .map((t) => ({ ref: refTo.text(t.id!), name: t.anonymizedName, text: forBoard(t, names), student: t })), [data, names]);
  const saved = useMemo<Item[]>(() => examples.map((e) => ({ ref: refTo.example(e.key), name: e.why || "Zonder uitleg", text: forBoard(e, names) })), [examples, names]);
  const items = [...own, ...saved];
  const [saving, setSaving] = useState<BoardText>();

  const chosenRemark = coverOnBoard(meta?.lessonPoint ?? "", names);
  const [point, setPoint] = useState((earlier?.saved === meta?.lessonPoint ? earlier?.point : undefined) ?? (meta?.lessonPointEdited ? meta.lessonPoint! : chosenRemark));
  const [chosen, setChosen] = useState<string[]>(() => earlier?.texts.filter((ref) => items.some((t) => t.ref === ref)) ?? []);
  const [ownQuestion, setQuestion] = useState(earlier?.question === defaultQuestion(earlier?.texts.length ?? 0) ? undefined : earlier?.question);
  const question = ownQuestion ?? defaultQuestion(chosen.length);

  // Niet de volgorde van aanklikken: wie eerst de sterkste kiest, zou die anders als A op het bord zetten
  const toggle = (ref: string) => setChosen(chosen.includes(ref) ? chosen.filter((c) => c !== ref) : shuffle([...chosen, ref]));
  const back = assignment ? "Terug naar klasbeeld" : "Terug naar je voorbeeldmap";
  const nothing = !point.trim() && chosen.length === 0;
  const named = coverOnBoard(point, names) !== point || coverOnBoard(question, names) !== question;

  const show = async () => {
    let saved = meta?.lessonPoint;
    const own = point.trim();
    // Ook woorden die je hier typt, komen bij de volgende opdracht terug
    if (assignment && own && own !== chosenRemark && own !== saved) {
      try {
        await saveAssignmentMeta(assignment.id!, { lessonPoint: own, lessonPointEdited: true });
        saved = own;
      } catch (error) {
        console.error("Save lesson point error:", error); // het bord gaat door
      }
    }
    openBoard({ from, saved, point: coverOnBoard(own, names), question: coverOnBoard(question.trim(), names), assignmentId: assignment?.id, texts: chosen }, navigate);
  };

  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="ghost" size="icon" onClick={() => navigate(assignment ? `/klasbeeld/${assignment.id}` : "/voorbeelden")} aria-label={back} title={back}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold leading-tight line-clamp-2 [overflow-wrap:anywhere]">{assignment?.title ?? "Voorbeeldmap"}</h1>
            <p className="text-sm text-muted-foreground">Laat zien in de klas</p>
          </div>
        </div>
        <HeaderNav />
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-3 pb-12 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-prose space-y-1">
            <h2 className="text-3xl font-extrabold leading-tight">Wat komt er op het bord?</h2>
            <p className="text-muted-foreground">Alleen wat je hier kiest, zonder namen, cijfers of groepen. <strong className="text-foreground">Zet de beamer pas aan als het bord in beeld is.</strong></p>
          </div>
          <Button
            size="lg"
            className="max-sm:w-full"
            disabled={nothing}
            onClick={() => void show()}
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
              {point && !meta?.lessonPointEdited && point === chosenRemark && (
                <p className="text-sm text-muted-foreground">Dit is letterlijk een opmerking bij een tekst. Zeg het liever in je eigen woorden.</p>
              )}
              {point.trim() && chosen.length > 0 && <p className="text-sm text-muted-foreground">Eerst kijkt de klas. Het lespunt verschijnt als je op het bord op <strong>Toon lespunt</strong> klikt.</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bord-vraag">Vraag aan de klas</Label>
              <Input id="bord-vraag" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} />
            </div>
            {named && <p role="status" className="text-sm font-semibold">Let op: hierin lijkt een leerling te staan. Op het bord komt daar [naam] of [tekst]. Pas de zin liever aan.</p>}

            {data && own.length === 0 && (
              <p className="text-muted-foreground">De teksten van deze opdracht staan op papier, dus die kun je hier niet kiezen.</p>
            )}
            {items.length > 0 && (
              <fieldset className="min-w-0 space-y-2">
                <legend className="font-semibold">Teksten om samen te lezen: geen, of hooguit drie</legend>
                <div className="max-h-80 overflow-y-auto rounded-lg border bg-card">
                  {[{ title: "Uit je voorbeeldmap", list: saved }, { title: "Uit deze opdracht", list: own }].map(({ title, list }) => list.length > 0 && (
                    <div key={title}>
                      {own.length > 0 && saved.length > 0 && <p className="bg-muted px-3 py-1 text-sm font-semibold">{title}</p>}
                      <ul className="divide-y">
                        {list.map(({ ref, name, text }) => {
                          const on = chosen.includes(ref);
                          return (
                            <li key={ref}>
                              <label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-muted/50 has-[:disabled]:cursor-default has-[:disabled]:opacity-60">
                                <Checkbox checked={on} disabled={!on && chosen.length >= MAX_ON_BOARD} onCheckedChange={() => toggle(ref)} className="mt-1" />
                                <span className="min-w-0">
                                  <span className="font-medium [overflow-wrap:anywhere]">{name}</span>
                                  <span className="block truncate text-sm text-muted-foreground">{text.pages?.length ? "Handgeschreven" : text.content}</span>
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </fieldset>
            )}
            <p className="text-sm">
              Liever geen werk van leerlingen? Zet twee verzonnen teksten op het bord met <Link to="/jury" className="font-semibold underline underline-offset-4">De klas als jury</Link>.
            </p>
          </div>

          {chosen.length > 0 && (
            <section aria-label="Voorbeeld van het bord" className="min-w-0 space-y-3">
              <p className="max-w-prose">
                <strong>Lees ze eerst na.</strong> Namen die de app kent, zijn afgedekt. Andere namen, namen op een foto en een naam zonder hoofdletter die ook een gewoon woord is, kunnen blijven staan.
                Klasgenoten kunnen werk ook herkennen aan het onderwerp, de stijl of het handschrift. Kies liever werk uit een andere klas, of vraag het de leerling eerst.
              </p>
              {chosen.map((ref, i) => {
                const item = items.find((t) => t.ref === ref);
                if (!item) return null; // intussen in een ander tabblad verwijderd
                return (
                  <article key={ref} className="rounded-lg border bg-card p-4 sm:px-6">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
                      <h3 className="min-w-0 [overflow-wrap:anywhere]"><strong className="text-xl">{LETTERS[i]}</strong> <span className="text-sm text-muted-foreground">({item.name}, niet op het bord)</span></h3>
                      {item.student && <Button variant="ghost" size="sm" className="-mr-3" onClick={() => setSaving(item.student)}><BookmarkPlus />Bewaar als voorbeeld</Button>}
                    </div>
                    <div className="max-h-72 overflow-y-auto more-below" tabIndex={0} aria-label={`Tekst ${LETTERS[i]}`} role="region">
                      <TextBody text={{ ...item.text, anonymizedName: `Tekst ${LETTERS[i]}` }} />
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </div>
      </main>
      {saving && (
        <ExampleDialog
          text={saving}
          names={names}
          invented={PRACTICE_TEXTS.some((t) => t.content === saving.content)}
          onClose={() => setSaving(undefined)}
          onSaved={() => { setSaving(undefined); onSaved(); }}
        />
      )}
    </div>
  );
}

export default Lesson;
