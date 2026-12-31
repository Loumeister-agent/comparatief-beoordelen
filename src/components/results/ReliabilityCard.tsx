// src/components/results/ReliabilityCard.tsx
import { Button } from "@/components/ui/button";
import { Krul } from "@/components/Krul";
import { COMPARISONS_TARGET } from "@/lib/constants";
import type { ExportData } from "@/lib/export";
import { comparisonAdvice, comparisonsLeft, getReliabilityStatus } from "@/lib/reliability-status";

interface ReliabilityCardProps {
  results: ExportData[];
  graphConnected: boolean;
  allPairsJudged: boolean;
  raterCount: number;
  onContinue: () => void;
}

const MESSAGES = {
  reliable: ["Er is genoeg vergeleken", `De teksten zijn gemiddeld ${COMPARISONS_TARGET} keer of vaker vergeleken. Volgens onderzoek is de rangorde dan meestal betrouwbaar. Een garantie is het niet.`],
  moderate: ["Redelijke uitslag", "De rangorde is bruikbaar, maar met meer vergelijkingen wordt hij zekerder."],
  insufficient: ["Voorlopige uitslag", "Vergelijk verder: de rangorde en de cijfers kunnen nog flink veranderen."],
} as const;

// Alle paren zijn gedaan: verder vergelijken helpt dezelfde beoordelaar niet
const EXHAUSTED = ["Voorlopige uitslag", "Alle teksten zijn met elkaar vergeleken. Laat nog iemand meebeoordelen voor een betrouwbaardere uitslag."] as const;

export function ReliabilityCard({ results, graphConnected, allPairsJudged, raterCount, onContinue }: ReliabilityCardProps) {
  if (results.length === 0) return null;

  const counts = results.map(r => r.judgementCount);
  const status = getReliabilityStatus(counts, graphConnected);
  const isReliable = status === "reliable";
  const exhausted = allPairsJudged && !isReliable;
  const [title, advice] = exhausted ? EXHAUSTED : MESSAGES[status];
  const left = comparisonsLeft(counts);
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
              : exhausted ? `${advice} ${guideline}`
              : `${advice} Nog ca. ${left} ${left === 1 ? "vergelijking" : "vergelijkingen"} te gaan. ${guideline}`}
        </p>
      </div>
      <Button variant={isReliable || exhausted ? "outline" : "default"} onClick={onContinue} className="no-print">
        Verder vergelijken
      </Button>
    </section>
  );
}
