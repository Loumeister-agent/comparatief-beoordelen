// src/components/results/ReliabilityCard.tsx
import { AlertCircle, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
const EXHAUSTED = ["Voorlopige uitslag", "Alle teksten zijn met elkaar vergeleken. Laat een collega meebeoordelen voor een betrouwbaardere uitslag."] as const;

export function ReliabilityCard({ results, graphConnected, allPairsJudged, onContinue }: ReliabilityCardProps) {
  if (results.length === 0) return null;

  const status = getReliabilityStatus(results, graphConnected);
  const isReliable = status === "reliable";
  const exhausted = allPairsJudged && !isReliable;
  const [title, advice] = exhausted ? EXHAUSTED : MESSAGES[status];
  const enough = results.filter(r => r.standardError <= SE_RELIABLE).length;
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
              : isReliable || exhausted ? advice : `${advice} ${enough} van de ${results.length} teksten zijn vaak genoeg vergeleken.`}
          </p>
        </div>
        <Button variant={isReliable || exhausted ? "outline" : "default"} onClick={onContinue} className="no-print">
          Verder vergelijken
        </Button>
      </CardContent>
    </Card>
  );
}
