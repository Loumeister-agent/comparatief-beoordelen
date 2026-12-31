// src/components/results/ReliabilityCard.tsx
import { AlertCircle, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  const Icon = isReliable ? CheckCircle : AlertCircle;

  return (
    <Card>
      <CardContent className="p-6 flex flex-wrap items-center gap-4">
        <Icon className={`w-6 h-6 flex-shrink-0 ${isReliable ? "text-secondary" : "text-amber-500"}`} />
        <div className="flex-1 min-w-60">
          <h2 className="font-semibold text-lg">{title}</h2>
          <p className="text-sm text-muted-foreground">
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
      </CardContent>
    </Card>
  );
}
