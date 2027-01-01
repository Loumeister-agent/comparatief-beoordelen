import { Label } from "@/components/ui/label";
import { canReachGrades, FIVE_FROM, fiveGroups, GRADES_FROM, minPerText, outlook, PER_TEXT_MAX, timeFor, workload } from "@/lib/per-text";

interface PerTextChoiceProps {
  texts: number;
  value: number;
  onChange: (perText: number) => void;
  /** Deze opdracht heeft al cijfers en houdt die */
  graded?: boolean;
  /** Zo vaak is elke tekst gemiddeld al vergeleken: een lager aantal kiezen neemt niets terug */
  reached?: number;
  /** Deze opdracht toont nu groepen */
  grouped?: boolean;
}

/** Kies hoe vaak elke tekst aan de beurt komt en zie vooraf wat dat kost en oplevert */
export function PerTextChoice({ texts, value, onChange, graded, reached = 0, grouped }: PerTextChoiceProps) {
  const { total, raters, each } = workload(texts, value);
  const real = Math.max(value, Math.floor(reached));
  const expected = outlook(real, graded ? 0 : texts); // met cijfers komen er geen vijf groepen
  const alone = raters === 1;

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <Label htmlFor="per-text" className="leading-snug">Hoe vaak wil je elke tekst gemiddeld vergelijken?</Label>
        <output htmlFor="per-text" className="shrink-0 text-2xl font-extrabold leading-none">{value} keer</output>
      </div>
      <div>
        <input
          id="per-text"
          type="range"
          min={minPerText(texts)}
          max={PER_TEXT_MAX}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-valuetext={`${value} keer: ${expected.label}`}
          className="block h-8 w-full cursor-pointer accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
        />
        <div className="flex justify-between text-sm text-muted-foreground" aria-hidden="true">
          <span>Minder werk</span>
          <span>Meer zekerheid</span>
        </div>
      </div>

      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3 border-y py-4 max-sm:[&>div]:flex max-sm:[&>div]:justify-between max-sm:[&>div]:gap-4">
        <div>
          <dt className="text-sm text-muted-foreground">{alone ? "Aantal keuzes" : "Keuzes per persoon"}</dt>
          <dd className="font-extrabold text-lg leading-tight">ca. {each}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{alone ? "Geschatte tijd" : "Tijd per persoon"}</dt>
          <dd className="font-extrabold text-lg leading-tight">{timeFor(each)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Betrouwbaarheid</dt>
          <dd className="font-extrabold text-lg leading-tight max-sm:text-right">
            {expected.label}
            {/* Het laatste vakje blijft altijd leeg: helemaal zeker wordt het nooit */}
            <span className="mt-1.5 flex gap-1" aria-hidden="true">
              {[1, 2, 3, 4].map((n) => (
                <span key={n} className={`h-2 w-8 rounded-full border border-foreground ${n <= expected.level ? "bg-foreground" : ""}`} />
              ))}
            </span>
          </dd>
        </div>
      </dl>

      <div className="space-y-2" aria-live="polite">
        <p><strong>Dit krijg je:</strong> {graded && real < GRADES_FROM ? "Deze opdracht heeft al cijfers. Die blijven staan, maar geven alleen een richting." : grouped && value < FIVE_FROM && real < GRADES_FROM && fiveGroups(real, texts) ? "Je hebt al genoeg vergeleken voor vijf groepen. Die blijven, ook met een lager aantal." : expected.result}{!graded && real < FIVE_FROM && fiveGroups(FIVE_FROM, texts) && ` Vanaf gemiddeld ${FIVE_FROM} keer worden het vijf groepen.`}{!graded && real < GRADES_FROM && (canReachGrades(texts, 1)
          ? ` Cijfers krijg je vanaf gemiddeld ${GRADES_FROM} keer; je kunt later altijd doorgaan.`
          : ` Cijfers krijg je vanaf gemiddeld ${GRADES_FROM} keer. Met ${texts} teksten lukt dat alleen samen met een collega.`)}</p>
        {!alone && (
          <p>
            <strong>Dit lukt niet alleen.</strong> Je krijgt elk paar maar één keer, dus met {texts} teksten kom je in je eentje tot {texts - 1} keer.
            Voor {value} keer zijn minstens {raters} beoordelaars nodig, samen ca. {total} keuzes.
          </p>
        )}
      </div>

      <div className="rounded-lg bg-muted/50 p-4 text-sm space-y-2">
        <p>
          <strong>In gewone woorden:</strong> stel dat je een klas op lengte wilt zetten, maar je mag steeds maar twee kinderen naast elkaar zien.
          Doe je dat bij elk kind {real} keer? {expected.child}
        </p>
        <p className="text-muted-foreground">
          Dit is een schatting uit onderzoek en een simulatie, geen belofte. {/* Nagespeeld vanaf 10 teksten */ value >= 5 && texts >= 10 && `In nagespeelde klassen stonden bij ${real} keer ${expected.right}. `}
          Lijken je teksten sterk op elkaar of zijn docenten het vaak oneens, dan is de uitslag minder zeker. De tijd rekent met 2 tot 4 minuten per keuze; korte teksten gaan sneller.
        </p>
      </div>
    </div>
  );
}
