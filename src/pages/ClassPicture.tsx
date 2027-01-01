import { useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Pencil, Presentation, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HeaderNav } from "@/components/HeaderNav";
import { Krul } from "@/components/Krul";
import { useResultsData } from "@/hooks/use-results-data";
import { classPicture, remarkKey } from "@/lib/class-picture";
import { hasResult } from "@/lib/export";
import { GROUPS } from "@/lib/groups";
import { coverStudents } from "@/lib/known-names";
import { OTHERS_HIDDEN } from "@/lib/remarks";
import { cn } from "@/lib/utils";

const ClassPicture = () => {
  const navigate = useNavigate();
  const { assignment, results, loading, feedbackData, othersHidden, names, lessonPoint, saveLessonPoint } = useResultsData();
  const groups = useMemo(() => classPicture(results, feedbackData, names), [results, feedbackData, names]);
  const [draft, setDraft] = useState<string>(); // gevuld zolang de docent het lespunt aanpast
  const wasEditing = useRef(false); // na het aanpassen gaat de focus terug naar de knop

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Laden...</p>
      </div>
    );
  }

  const without = results.filter((r) => !r.comments).length;
  const waiting = results.filter((r) => r.comments && !hasResult(r)).length;
  // Een gekozen opmerking volgt de lijst: een naam die later bekend wordt, verdwijnt ook hier. Eigen woorden blijven staan.
  const point = lessonPoint && (lessonPoint.edited ? lessonPoint.text : coverStudents(lessonPoint.text, names));
  const isChosen = (text: string) => !!point && !lessonPoint.edited && remarkKey(text) === remarkKey(point);
  const note = !point ? "Welke opmerking is een les waard? Klik erop."
    : lessonPoint.edited && coverStudents(point, names) !== point ? "Let op: hierin lijkt een leerling te staan. Pas dat aan voordat je het lespunt laat zien."
    : !lessonPoint.edited && !groups.flat().some((r) => isChosen(r.text)) ? "Deze opmerking staat niet meer in de lijst. Kies een andere, pas het lespunt aan of wis het."
    : "Bewaard bij deze opdracht. Klik op een andere opmerking om te wisselen.";
  const choose = (next?: { text: string; edited?: boolean }) => { setDraft(undefined); void saveLessonPoint(next); };
  const toLesson = (
    <Button variant="outline" onClick={() => navigate(`/les/${assignment?.id}`)}>
      <Presentation className="w-4 h-4" />
      Laat zien in de klas
    </Button>
  );
  const empty = without === results.length;

  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="ghost" size="icon" onClick={() => navigate(`/in-de-les?opdracht=${assignment?.id}`)} className="no-print" aria-label="Terug naar In de les" title="Terug naar In de les">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold leading-tight line-clamp-2 [overflow-wrap:anywhere]">{assignment?.title}</h1>
            <p className="text-sm text-muted-foreground">Klasbeeld</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center no-print">
          {!empty && <Button asChild variant="link" className="px-2 text-foreground underline"><Link to={`/results/${assignment?.id}`}>Resultaten</Link></Button>}
          <HeaderNav />
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-3 pb-12 space-y-6">
        {empty ? (
          <div className="max-w-prose space-y-4">
            <h2 className="text-3xl font-extrabold">Nog geen opmerkingen</h2>
            <p>Typ een korte opmerking onder een tekst tijdens het vergelijken, of bij Leerlingfeedback. Hier zie je ze dan per groep bij elkaar.</p>
            {othersHidden && <p>{OTHERS_HIDDEN}</p>}
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => navigate(`/results/${assignment?.id}`)}>Terug naar resultaten</Button>
              {toLesson}
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              {draft === undefined ? (
                <div className="max-w-prose min-w-0 space-y-1" role="status">
                  <h2 className="text-3xl font-extrabold leading-tight [overflow-wrap:anywhere]">{point ? `Lespunt: ${point}` : "Kies een lespunt"}</h2>
                  <p className="text-muted-foreground no-print">{note}</p>
                </div>
              ) : (
                <form
                  className="w-full max-w-prose space-y-2 no-print"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const text = draft.trim();
                    choose(text === point ? lessonPoint : text ? { text, edited: true } : undefined);
                  }}
                >
                  <label htmlFor="lespunt" className="font-semibold">Lespunt in je eigen woorden</label>
                  <Input id="lespunt" value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus />
                  <div className="flex gap-2">
                    <Button type="submit">Bewaar</Button>
                    <Button type="button" variant="ghost" onClick={() => setDraft(undefined)}>Annuleren</Button>
                  </div>
                </form>
              )}
              <div className="flex flex-wrap gap-2 no-print">
                {point && draft === undefined && <>
                  <Button variant="ghost" onClick={() => choose()}>Wis lespunt</Button>
                  <Button variant="outline" autoFocus={wasEditing.current} onClick={() => { wasEditing.current = true; setDraft(point); }}>
                    <Pencil className="w-4 h-4" />
                    Pas aan
                  </Button>
                </>}
                <Button variant="outline" onClick={() => window.print()}>
                  <Printer className="w-4 h-4" />
                  Afdrukken
                </Button>
                {draft === undefined && toLesson}
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-3 print:grid-cols-3 items-start">
              {GROUPS.map((title, i) => (
                <section key={title} aria-label={title} className="rounded-lg border bg-card shadow-sm p-4 sm:p-5">
                  <h3 className="text-xl font-extrabold leading-tight">{title}</h3>
                  {groups[i].length === 0 && <p className="mt-2 text-sm text-muted-foreground">Geen opmerkingen</p>}
                  <ul className="mt-3 divide-y">
                    {groups[i].map(({ text, count }) => {
                      const chosen = isChosen(text);
                      return (
                        <li key={text}>
                          <button
                            type="button"
                            aria-pressed={chosen}
                            onClick={() => { wasEditing.current = false; choose(chosen ? undefined : { text }); }}
                            className={cn(
                              "relative -mx-2 w-[calc(100%+1rem)] min-h-11 rounded-md py-2 pl-2 pr-12 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              chosen && "font-bold",
                            )}
                          >
                            <span className="whitespace-pre-line [overflow-wrap:anywhere]">{text}</span>
                            {count > 1 && <span className="block text-sm font-normal text-muted-foreground">bij {count} teksten</span>}
                            {chosen && <Krul draw className="absolute right-2 top-1 h-9" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>

            <p className="text-sm text-muted-foreground max-w-prose">
              {othersHidden && `${OTHERS_HIDDEN} `}
              {without > 0 && `Bij ${without} van de ${results.length} teksten staat geen opmerking. `}
              {waiting > 0 && `Opmerkingen bij ${waiting} ${waiting === 1 ? "tekst" : "teksten"} ontbreken hier, want daarvoor is nog te weinig vergeleken. `}
              Je ziet wat opviel tijdens het vergelijken, niet hoe vaak iets in de klas voorkomt.
              {" "}{results.some((r) => r.place?.names.length === 5) && "Hier staan drie groepen, ook al heeft je uitslag er vijf. "}
              Een tekst dicht bij een grens kan ook in de groep ernaast horen.
            </p>
            <p className="text-sm text-muted-foreground max-w-prose">
              Namen die de app kent, zijn vervangen door [naam]; initialen en andere namen blijven staan. Een leerling kan een opmerking toch herkennen. Gebruik daarom <strong>Laat zien in de klas</strong>, en niet deze pagina.
            </p>
          </>
        )}
      </main>
    </div>
  );
};

export default ClassPicture;
