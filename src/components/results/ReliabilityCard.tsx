// src/components/results/ReliabilityCard.tsx
import { Button } from "@/components/ui/button";
import { Krul } from "@/components/Krul";
import { COMPARISONS_TARGET } from "@/lib/constants";
import type { ExportData } from "@/lib/export";
import { comparisonAdvice, comparisonsLeft, getReliabilityStatus, needsMoreRaters, type whatHelps } from "@/lib/reliability-status";

interface ReliabilityCardProps {
  results: ExportData[];
  graphConnected: boolean;
  allPairsJudged: boolean;
  raterCount: number;
  /** Wat de beoordelaar op dit apparaat nog kan doen */
  own: { canContinue: boolean; left: number; judged: boolean; help: ReturnType<typeof whatHelps> };
  onContinue: () => void;
  onOwnJudgements: () => void;
}

const MESSAGES = {
  reliable: ["Er is genoeg vergeleken", `De teksten zijn gemiddeld ${COMPARISONS_TARGET} keer of vaker vergeleken. Volgens onderzoek is de rangorde dan meestal betrouwbaar. Een garantie is het niet.`],
  moderate: ["Redelijke uitslag", "De rangorde is bruikbaar, maar met meer vergelijkingen wordt hij zekerder."],
  insufficient: ["Voorlopige uitslag", "Vergelijk verder: de rangorde en de cijfers kunnen nog flink veranderen."],
} as const;

export function ReliabilityCard({ results, graphConnected, allPairsJudged, raterCount, own, onContinue, onOwnJudgements }: ReliabilityCardProps) {
  if (results.length === 0) return null;

  const counts = results.map(r => r.judgementCount);
  const status = getReliabilityStatus(counts, graphConnected);
  const isReliable = status === "reliable";
  // Alle paren zijn op: verder vergelijken helpt dezelfde beoordelaar niet
  const exhausted = (allPairsJudged || !own.canContinue) && !isReliable;
  const [title, advice] = exhausted
    ? ["Voorlopige uitslag", `${allPairsJudged ? "Alle teksten zijn met elkaar vergeleken." : "Er zijn geen paren meer voor jou."} ${own.help.text}${own.help.button ? ` Klik daarvoor op het startscherm op "${own.help.button}".` : ""}`]
    : MESSAGES[status];
  const left = comparisonsLeft(counts);
  // Anders lijkt dit getal in tegenspraak met de teller op het vergelijkscherm
  const forAll = raterCount > 1 || needsMoreRaters(results.length, raterCount)
    ? ` voor alle beoordelaars samen${own.left > 0 && own.left < left ? `, waarvan ca. ${own.left} voor jou` : ""}`
    : "";
  const guideline = comparisonAdvice(results.length, raterCount);

  return (
    <section className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="flex-1 min-w-60">
        <h2 className="flex items-center gap-3 text-3xl sm:text-4xl font-extrabold leading-none tracking-tight text-balance">
          {isReliable && <Krul className="h-14 -my-2" />}
          {title}
        </h2>
        <p className="mt-2 text-muted-foreground max-w-prose">
          {!graphConnected
            ? "Sommige teksten zijn nog niet met de rest vergeleken. Vergelijk verder voor een volledige rangorde."
            : isReliable ? advice
              : exhausted ? advice
              : `${advice} Nog ca. ${left} ${left === 1 ? "vergelijking" : "vergelijkingen"} te gaan${forAll}.`}
        </p>
        {!isReliable && <p className="mt-2 text-sm text-muted-foreground max-w-prose">{guideline}</p>}
      </div>
      {own.canContinue ? (
        <Button variant={exhausted ? "outline" : "default"} onClick={onContinue} className="no-print">
          Verder vergelijken
        </Button>
      ) : own.judged && (
        <Button variant="outline" onClick={onOwnJudgements} className="no-print">
          Mijn oordelen
        </Button>
      )}
    </section>
  );
}
