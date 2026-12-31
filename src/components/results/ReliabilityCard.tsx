// src/components/results/ReliabilityCard.tsx
import { Button } from "@/components/ui/button";
import { Krul } from "@/components/Krul";
import { SE_RELIABLE } from "@/lib/constants";
import type { ExportData } from "@/lib/export";
import { getReliabilityStatus } from "@/lib/reliability-status";

interface ReliabilityCardProps {
  results: ExportData[];
  graphConnected: boolean;
  allPairsJudged: boolean;
  onContinue: () => void;
}

const MESSAGES = {
  reliable: ["De uitslag is betrouwbaar", "Je kunt stoppen met vergelijken."],
  moderate: ["Bijna klaar", "Met nog een paar vergelijkingen is de uitslag betrouwbaar."],
  insufficient: ["Voorlopige uitslag", "Vergelijk verder: de rangorde en de cijfers kunnen nog flink veranderen."],
} as const;

// Alle paren zijn gedaan: verder vergelijken helpt dezelfde beoordelaar niet
const EXHAUSTED = ["Voorlopige uitslag", "Alle teksten zijn met elkaar vergeleken. Laat nog iemand meebeoordelen voor een betrouwbaardere uitslag."] as const;

export function ReliabilityCard({ results, graphConnected, allPairsJudged, onContinue }: ReliabilityCardProps) {
  if (results.length === 0) return null;

  const status = getReliabilityStatus(results, graphConnected);
  const isReliable = status === "reliable";
  const exhausted = allPairsJudged && !isReliable;
  const [title, advice] = exhausted ? EXHAUSTED : MESSAGES[status];
  const enough = results.filter(r => r.standardError <= SE_RELIABLE).length;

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
            : isReliable || exhausted ? advice : `${advice} ${enough} van de ${results.length} teksten zijn vaak genoeg vergeleken.`}
        </p>
      </div>
      <Button variant={isReliable || exhausted ? "outline" : "default"} onClick={onContinue} className="no-print">
        Verder vergelijken
      </Button>
    </section>
  );
}
