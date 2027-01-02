import { MessageSquare } from "lucide-react";
import { hasResult, type ExportData } from "@/lib/export";
import { doubtText } from "@/lib/groups";
import { byStudent, studentLabel, studentLines } from "@/lib/known-names";
import { cn } from "@/lib/utils";

interface GroupsCardProps {
  results: ExportData[]; // op groep en naam, met place gevuld
  onSelectStudent: (student: ExportData) => void;
}

/** Uitslag van de eerste ronde: drie of vijf groepen met twijfelgevallen, zonder volgorde en zonder cijfers */
export function GroupsCard({ results, onSelectStudent }: GroupsCardProps) {
  const names = results.find((r) => r.place)!.place!.names;
  const five = names.length === 5;
  const waiting = results.filter((r) => !hasResult(r));
  const sizes = names.map((_, group) => results.filter((r) => r.place?.group === group).length);
  return (
    <section aria-label={five ? "Vijf groepen" : "Drie groepen"}>
      <div className={cn("grid gap-4 items-start", five ? "lg:grid-cols-5" : "lg:grid-cols-3")}>
        {names.map((title, group) => {
          const members = byStudent(results.filter((r) => r.place?.group === group));
          return (
            <div key={title} className={cn("rounded-lg border bg-card shadow-sm p-4", !five && "sm:p-5")}>
              <h3 className="text-xl font-extrabold leading-tight">{title}</h3>
              <p className="text-sm text-muted-foreground">{members.length} {members.length === 1 ? "tekst" : "teksten"}</p>
              <ul className="mt-3 divide-y">
                {members.map((r) => (
                  <li key={r.textId}>
                    <button
                      type="button"
                      onClick={() => onSelectStudent(r)}
                      className="w-full rounded-md py-2 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <span className="min-w-0 [overflow-wrap:anywhere]">{studentLines(r)[0]}</span>
                        {r.comments && <MessageSquare className="w-4 h-4 shrink-0 text-muted-foreground" aria-label="Met opmerkingen" />}
                      </span>
                      {studentLines(r)[1] && <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">{studentLines(r)[1]}</span>}
                      {r.place!.doubt.length > 0 && <span className="block text-sm">Twijfel: {doubtText(r.place!).toLowerCase()}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      {waiting.length > 0 && (
        <div className="mt-4">
          <h3 className="font-extrabold">Nog geen groep</h3>
          <ul>
            {waiting.map((r) => (
              <li key={r.textId}>
                <button type="button" onClick={() => onSelectStudent(r)} className="rounded-md py-1 text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="font-medium">{studentLabel(r)}</span>: {r.reliability.charAt(0).toLowerCase() + r.reliability.slice(1)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-4 text-sm text-muted-foreground max-w-prose">
        {Math.max(...sizes) - Math.min(...sizes) > 1 && "De groepen zijn niet even groot, want teksten met dezelfde uitslag blijven bij elkaar. "}
        Binnen een groep staan de teksten op naam, niet op volgorde. De groepen vergelijken de teksten met elkaar: ook in een sterke klas is er een onderste groep.
        Bij "Twijfel" ligt de tekst dicht bij de grens. Lees die nog eens. Ook een tekst zonder twijfel kan in de verkeerde groep staan.
        {" "}{five && "In nagespeelde klassen stond met vijf groepen iets minder dan de helft van de teksten in de goede groep. De meeste andere stonden er één groep naast. "}
        Klik op een tekst om de vergelijkingen en opmerkingen te zien.
      </p>
    </section>
  );
}
