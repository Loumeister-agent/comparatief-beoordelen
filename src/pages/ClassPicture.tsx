import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeaderNav } from "@/components/HeaderNav";
import { Krul } from "@/components/Krul";
import { useResultsData } from "@/hooks/use-results-data";
import { classPicture } from "@/lib/class-picture";
import { hasResult } from "@/lib/export";
import { GROUPS } from "@/lib/groups";
import { cn } from "@/lib/utils";

const ClassPicture = () => {
  const navigate = useNavigate();
  const { assignment, results, loading, feedbackData, names, lessonPoint, saveLessonPoint } = useResultsData();
  const groups = useMemo(() => classPicture(results, feedbackData, names), [results, feedbackData, names]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Laden...</p>
      </div>
    );
  }

  const without = results.filter((r) => !r.comments).length;
  const waiting = results.filter((r) => r.comments && !hasResult(r)).length;
  const empty = without === results.length;

  return (
    <div className="min-h-screen">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="ghost" size="icon" onClick={() => navigate(`/results/${assignment?.id}`)} className="no-print" aria-label="Terug naar resultaten" title="Terug naar resultaten">
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold leading-tight line-clamp-2 [overflow-wrap:anywhere]">{assignment?.title}</h1>
            <p className="text-sm text-muted-foreground">Klasbeeld</p>
          </div>
        </div>
        <HeaderNav className="no-print" />
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-3 pb-12 space-y-6">
        {empty ? (
          <div className="max-w-prose space-y-4">
            <h2 className="text-3xl font-extrabold">Nog geen opmerkingen</h2>
            <p>Typ tijdens het vergelijken een korte opmerking onder een tekst. Hier zie je ze dan per groep bij elkaar.</p>
            <Button onClick={() => navigate(`/results/${assignment?.id}`)}>Terug naar resultaten</Button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-prose min-w-0 space-y-1" role="status">
                <h2 className="text-3xl font-extrabold leading-tight [overflow-wrap:anywhere]">{lessonPoint ? `Lespunt: ${lessonPoint}` : "Kies een lespunt"}</h2>
                <p className="text-muted-foreground no-print">
                  {lessonPoint ? "Bewaard bij deze opdracht. Klik op een andere opmerking om te wisselen." : "Welke opmerking is een les waard? Klik erop."}
                </p>
              </div>
              <div className="flex gap-2 no-print">
                {lessonPoint && <Button variant="ghost" onClick={() => saveLessonPoint(undefined)}>Wis lespunt</Button>}
                <Button variant="outline" onClick={() => window.print()}>
                  <Printer className="w-4 h-4" />
                  Afdrukken
                </Button>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-3 print:grid-cols-3 items-start">
              {GROUPS.map((title, i) => (
                <section key={title} aria-label={title} className="rounded-lg border bg-card shadow-sm p-4 sm:p-5">
                  <h3 className="text-xl font-extrabold leading-tight">{title}</h3>
                  {groups[i].length === 0 && <p className="mt-2 text-sm text-muted-foreground">Geen opmerkingen</p>}
                  <ul className="mt-3 divide-y">
                    {groups[i].map(({ text, count }) => {
                      const chosen = text === lessonPoint;
                      return (
                        <li key={text}>
                          <button
                            type="button"
                            aria-pressed={chosen}
                            onClick={() => saveLessonPoint(chosen ? undefined : text)}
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
              {without > 0 && `Bij ${without} van de ${results.length} teksten staat geen opmerking. `}
              {waiting > 0 && `Opmerkingen bij ${waiting} ${waiting === 1 ? "tekst" : "teksten"} ontbreken hier, want daarvoor is nog te weinig vergeleken. `}
              Je ziet wat opviel tijdens het vergelijken, niet hoe vaak iets in de klas voorkomt.
              Een tekst dicht bij een grens kan ook in de groep ernaast horen.
            </p>
            <p className="text-sm text-muted-foreground max-w-prose">
              Namen die de app kent, zijn vervangen door [naam]. Een leerling kan een opmerking toch herkennen. Laat de klas daarom het lespunt zien, niet deze pagina.
            </p>
          </>
        )}
      </main>
    </div>
  );
};

export default ClassPicture;
