// src/components/results/ReliabilityCard.tsx
import { Button } from "@/components/ui/button";
import { Krul } from "@/components/Krul";
import type { ExportData } from "@/lib/export";
import { canReachGrades, FIVE_FROM, fiveGroups, gradeCaution, GRADES_FROM } from "@/lib/per-text";
import { comparisonAdvice, comparisonsLeft, getReliabilityStatus, needsMoreRaters, type whatHelps } from "@/lib/reliability-status";

interface ReliabilityCardProps {
  results: ExportData[];
  /** Het doel: het gemiddelde aantal vergelijkingen per tekst */
  perText: number;
  graphConnected: boolean;
  allPairsJudged: boolean;
  raterCount: number;
  /** Wat de beoordelaar op dit apparaat nog kan doen */
  own: { canContinue: boolean; shareDone: boolean; left: number; judged: boolean; help: ReturnType<typeof whatHelps> };
  onContinue: () => void;
  onOwnJudgements: () => void;
  /** Na een eerste ronde: een hoger aantal kiezen */
  onMore: () => void;
}

const MESSAGES = {
  reliable: ["Klaar met vergelijken", "De rangorde is dan meestal vrij stevig, maar een garantie is het niet."],
  moderate: ["Bijna klaar", "De rangorde is bruikbaar, maar met meer vergelijkingen wordt hij zekerder."],
  insufficient: ["Voorlopige uitslag", "Vergelijk verder: de rangorde en de cijfers kunnen nog flink veranderen."],
} as const;

export function ReliabilityCard({ results, perText, graphConnected, allPairsJudged, raterCount, own, onContinue, onOwnJudgements, onMore }: ReliabilityCardProps) {
  if (results.length === 0) return null;

  const counts = results.map(r => r.judgementCount);
  const status = getReliabilityStatus(counts, graphConnected, perText);
  const isReliable = status === "reliable";
  // Alle paren zijn op: verder vergelijken helpt dezelfde beoordelaar niet
  const exhausted = (!own.canContinue || own.shareDone) && !isReliable;
  const alone = !canReachGrades(results.length, raterCount);
  const groups = results.some(r => r.place);
  const five = results.some(r => r.place?.names.length === 5);
  const placed = results.filter(r => r.place).length; // een wachtende tekst telt nog niet voor het aantal groepen
  const doubtful = results.filter(r => r.place?.doubt.length).length;
  const doubts = doubtful === 0 ? "" : ` Bij ${doubtful} ${doubtful === 1 ? "tekst" : "teksten"} is de groep onzeker.`;
  const [title, message] = !groups
    ? [MESSAGES[status][0], isReliable ? `De teksten zijn gemiddeld ${perText} keer of vaker vergeleken. ${gradeCaution(counts) ? "Dat geeft een redelijk beeld. De cijfers geven alleen een richting." : MESSAGES.reliable[1]}` : MESSAGES[status][1]]
    : isReliable
      ? ["Eerste ronde klaar", `Je hebt ${five ? "vijf" : "drie"} groepen.${doubts} Je kunt hier stoppen.${!five && fiveGroups(FIVE_FROM, placed) ? ` Vanaf gemiddeld ${FIVE_FROM} keer per tekst worden het vijf groepen.` : ""} Wil je een volgorde met cijfers? Dan is gemiddeld minstens ${GRADES_FROM} keer per tekst nodig${alone ? `. Met ${results.length} teksten lukt dat alleen als er een collega bij komt` : ""}; je keuzes tot nu toe blijven meetellen.`]
      : ["Tussenstand", `Dit zijn voorlopige groepen, ze kunnen nog flink veranderen.${!five && fiveGroups(perText, placed) ? ` Vijf groepen zie je vanaf gemiddeld ${FIVE_FROM} vergelijkingen per tekst.` : ""}${perText >= GRADES_FROM ? ` Cijfers zie je vanaf gemiddeld ${GRADES_FROM} vergelijkingen per tekst.` : ""}`];
  const advice = exhausted
    ? `${own.shareDone ? "Jouw deel is klaar." : allPairsJudged ? "Alle teksten zijn met elkaar vergeleken." : "Er zijn geen paren meer voor jou."} ${own.help.text}${own.help.button ? ` Klik daarvoor op het startscherm op "${own.help.button}".` : ""}`
    : message;
  const left = comparisonsLeft(counts, perText);
  // Anders lijkt dit getal in tegenspraak met de teller op het vergelijkscherm
  const forAll = raterCount > 1 || (own.left > 0 && own.left < left) || needsMoreRaters(results.length, raterCount, perText)
    ? ` voor alle beoordelaars samen${own.left > 0 && own.left < left ? `, waarvan ca. ${own.left} voor jou` : ""}`
    : "";
  const guideline = comparisonAdvice(counts, raterCount, perText);

  return (
    <section className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="flex-1 min-w-60">
        <h2 className="flex items-center gap-3 text-3xl sm:text-4xl font-extrabold leading-none tracking-tight text-balance">
          {isReliable && <Krul className="h-14 -my-2" />}
          {title}
        </h2>
        <p className="mt-2 text-muted-foreground max-w-prose">
          {!graphConnected && !own.shareDone
            ? "Sommige teksten zijn nog niet met de rest vergeleken. Vergelijk verder voor een volledige rangorde."
            : isReliable ? advice
              : exhausted ? advice
              : `${advice} Nog ca. ${left} ${left === 1 ? "vergelijking" : "vergelijkingen"} te gaan${forAll}.`}
        </p>
        {!isReliable && <p className="mt-2 text-sm text-muted-foreground max-w-prose">{guideline}</p>}
      </div>
      <div className="flex flex-wrap gap-2 no-print">
      {groups && isReliable && <Button onClick={onMore}>{alone ? "Cijfers met een collega" : "Doorgaan voor cijfers"}</Button>}
      {own.canContinue ? (
        <Button onClick={onContinue}>
          Verder vergelijken
        </Button>
      ) : own.judged && (
        <Button variant="outline" onClick={onOwnJudgements}>
          Mijn oordelen
        </Button>
      )}
      </div>
    </section>
  );
}
