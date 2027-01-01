// src/components/results/DisagreementsCard.tsx
import { useState } from "react";
import { AlertCircle, CheckCircle, ChevronDown, ChevronUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { choiceName, type Disagreement } from "@/lib/rater-analysis";
import { pairKey } from "@/lib/utils";

interface DisagreementsCardProps {
  disagreements: Disagreement[];
  /** Wat bij het bespreken is afgesproken */
  agreement?: string;
  /** Zonder paar: alle paren die nog open staan */
  onDiscuss: (pair?: string) => void;
}

export function DisagreementsCard({ disagreements, agreement, onDiscuss }: DisagreementsCardProps) {
  const [expanded, setExpanded] = useState(false);

  if (disagreements.length === 0 && !agreement) return null;

  const open = disagreements.filter(d => !d.finalWinner);
  const settled = disagreements.filter(d => d.finalWinner);
  const Icon = open.length > 0 ? AlertCircle : CheckCircle;

  return (
    <Card>
      <CardContent className="p-6">
        <button
          className="flex items-center gap-2 w-full text-left"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
        >
          <Icon className={`w-5 h-5 ${open.length > 0 ? "text-foreground" : "text-secondary"}`} />
          <h2 className="font-extrabold text-xl flex-1">
            Meningsverschillen ({disagreements.length})
          </h2>
          {expanded ? <ChevronUp className="w-4 h-4 no-print" /> : <ChevronDown className="w-4 h-4 no-print" />}
        </button>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {open.length === 0
              ? "Jullie hebben alles besproken."
              : `Over ${open.length === 1 ? "één paar" : `${open.length} paren`} kozen jullie verschillend en is nog geen eindoordeel.`}
          </p>
          {open.length > 0 && (
            <Button variant="outline" onClick={() => onDiscuss()} className="no-print">
              Bespreek meningsverschillen
            </Button>
          )}
        </div>

        {agreement && (
          <p className="mt-3 [overflow-wrap:anywhere]"><span className="font-medium">Afspraak voor de volgende keer: </span>{agreement}</p>
        )}

        {/* Ingeklapt wel afdrukken */}
        <div className={`mt-4 space-y-3 ${expanded ? "" : "hidden print:block"}`}>
          {/* Wie wat koos blijft verborgen tot er een eindoordeel is, zodat je onbevangen kiest */}
          {open.map(d => (
            <div key={pairKey(d.textAId, d.textBId)} className="p-3 border rounded-lg flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{d.textAName} of {d.textBName}?</span>
              <span className="text-sm text-muted-foreground">Nog te bespreken</span>
            </div>
          ))}
          {settled.map(d => (
            <div key={pairKey(d.textAId, d.textBId)} className="p-3 border rounded-lg">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="font-medium">{d.textAName} of {d.textBName}?</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="no-print"
                  aria-label={`Wijzig eindoordeel over ${d.textAName} en ${d.textBName}`}
                  onClick={() => onDiscuss(pairKey(d.textAId, d.textBId))}
                >
                  Wijzig
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge className="text-xs">Eindoordeel: {choiceName(d, d.finalWinner!)}</Badge>
                {d.raterVotes.map((v, i) => (
                  <Badge key={i} variant="outline" className="text-xs">
                    {v.raterName}: {choiceName(d, v.winner)}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
