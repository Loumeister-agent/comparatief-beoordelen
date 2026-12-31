// src/components/results/ResultsTable.tsx
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Eye, EyeOff, ArrowUpDown, ArrowUp, ArrowDown, Lock, MessageSquare, HelpCircle, Pencil, Search } from "lucide-react";
import { ExportData } from "@/lib/export";
import type { Anchor as AnchorType } from "@/lib/db";
import type { SplitHalfResult } from "@/lib/split-half";
import { fileNameOf, formatGrade } from "@/lib/utils";

interface ResultsTableProps {
  results: ExportData[];
  anchors: AnchorType[];
  splitHalf: SplitHalfResult | null;
  onSelectStudent: (student: ExportData) => void;
  onOpenAnchorDialog: (textId: number, name: string, currentGrade: number) => void;
}

type SortColumn = 'rank' | 'name';
type SortDirection = 'asc' | 'desc';

// Korte vorm op het scherm; de exports houden de volledige tekst
const RELIABLE_SHORT: Record<string, string> = {
  "Resultaat betrouwbaar": "Ja",
  "Nog enkele vergelijkingen nodig": "Bijna",
};

export function ResultsTable({ results, anchors, splitHalf, onSelectStudent, onOpenAnchorDialog }: ResultsTableProps) {
  const [showDetails, setShowDetails] = useState(false);
  const [sortColumn, setSortColumn] = useState<SortColumn>('rank');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [filterQuery, setFilterQuery] = useState('');

  const handleSort = (column: SortColumn) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  const sortHeader = (column: SortColumn, label: string, className?: string) => {
    const active = sortColumn === column;
    const Icon = !active ? ArrowUpDown : sortDirection === 'asc' ? ArrowUp : ArrowDown;
    return (
      <TableHead className={className} aria-sort={active ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button type="button" onClick={() => handleSort(column)} className="inline-flex items-center gap-1 hover:text-foreground">
          {label}
          <Icon className="w-4 h-4 no-print" />
        </button>
      </TableHead>
    );
  };

  const query = filterQuery.trim().toLowerCase();
  const filteredResults = query
    ? results.filter(r => `${r.anonymizedName} ${r.originalFilename ?? ''}`.toLowerCase().includes(query))
    : results;

  const sortedResults = [...filteredResults].sort((a, b) => {
    if (sortColumn === 'name') {
      const comparison = a.anonymizedName.localeCompare(b.anonymizedName, 'nl');
      return sortDirection === 'asc' ? comparison : -comparison;
    }
    const comparison = a.rank - b.rank;
    return sortDirection === 'asc' ? comparison : -comparison;
  });

  const hasAnchors = anchors.length > 0;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
        <CardTitle className="text-xl">Rangorde</CardTitle>
        {results.length > 10 && (
          <div className="flex items-center gap-2 no-print">
            {query && (
              <span className="text-sm text-muted-foreground" aria-live="polite">
                {sortedResults.length} van {results.length}
              </span>
            )}
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Zoek leerling"
                aria-label="Zoek leerling"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                className="pl-8 h-9 w-48"
              />
            </div>
          </div>
        )}
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              {sortHeader('rank', 'Rang', 'w-16 px-2 sm:w-20 sm:px-4')}
              {sortHeader('name', 'Tekst')}
              <TableHead className="hidden sm:table-cell">Label</TableHead>
              <TableHead className="text-right">
                {hasAnchors ? 'Berekend cijfer' : 'Cijfer'}
              </TableHead>
              {hasAnchors && (
                <TableHead className="text-right">Geijkt cijfer</TableHead>
              )}
              {showDetails && (
                <>
                  <TableHead className="text-right">
                    <TooltipProvider delayDuration={200}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex items-center gap-1 cursor-help justify-end">
                            Theta (&theta;)
                            <HelpCircle className="w-3.5 h-3.5 text-muted-foreground" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top">
                          <p className="max-w-xs">Geschatte kwaliteitsscore. Hoger = betere tekst. Het gemiddelde is 0.</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </TableHead>
                  <TableHead className="text-right">
                    <TooltipProvider delayDuration={200}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex items-center gap-1 cursor-help justify-end">
                            SE
                            <HelpCircle className="w-3.5 h-3.5 text-muted-foreground" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top">
                          <p className="max-w-xs">Standaardfout: hoe zeker de score is. Lager = betrouwbaarder. Onder 0.75 is goed.</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </TableHead>
                  <TableHead className="text-right">
                    <TooltipProvider delayDuration={200}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex items-center gap-1 cursor-help justify-end">
                            Infit
                            <HelpCircle className="w-3.5 h-3.5 text-muted-foreground" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top">
                          <p className="max-w-xs">Meet of beoordelaars het eens zijn over deze tekst. Rond 1.0 is normaal. Boven 1.3: beoordelaars twijfelen — bekijk de oordelen en overweeg extra vergelijkingen. Onder 0.7: iedereen is het opvallend eens, geen actie nodig.</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </TableHead>
                  <TableHead className="text-right">
                    <TooltipProvider delayDuration={200}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex items-center gap-1 cursor-help justify-end">
                            Beoordelingen
                            <HelpCircle className="w-3.5 h-3.5 text-muted-foreground" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top">
                          <p className="max-w-xs">Hoeveel vergelijkingen deze tekst heeft gehad.</p>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </TableHead>
                </>
              )}
              <TableHead className="hidden sm:table-cell">Betrouwbaar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedResults.map((r) => {
              const isAnchor = anchors.some(a => a.textId === r.textId);
              const reliable = RELIABLE_SHORT[r.reliability] ?? 'Nog niet';
              return (
                <TableRow key={r.textId} className="cursor-pointer hover:bg-muted/50" onClick={() => onSelectStudent(r)}>
                  <TableCell className="font-bold text-lg px-2 sm:px-4">{r.rank}</TableCell>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="text-left whitespace-nowrap underline-offset-4 hover:underline"
                        onClick={(e) => { e.stopPropagation(); onSelectStudent(r); }}
                      >
                        {r.anonymizedName}
                      </button>
                      {r.comments && <MessageSquare className="w-4 h-4 text-muted-foreground" aria-label="Met opmerkingen" />}
                    </div>
                    {fileNameOf(r) && (
                      <div className="text-xs font-normal text-muted-foreground [overflow-wrap:anywhere]">{fileNameOf(r)}</div>
                    )}
                    <div className="sm:hidden text-xs font-normal text-muted-foreground">Betrouwbaar: {reliable.toLowerCase()}</div>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {r.label}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <span className={`font-bold text-lg ${hasAnchors ? 'text-muted-foreground' : ''}`}>
                        {formatGrade(r.grade)}
                      </span>
                      <button
                        type="button"
                        className={`p-2 rounded hover:bg-muted transition-colors no-print ${isAnchor ? 'text-primary' : 'text-muted-foreground'}`}
                        title={isAnchor ? 'Vast cijfer aanpassen' : 'Cijfer vastzetten'}
                        aria-label={`${isAnchor ? 'Vast cijfer aanpassen' : 'Cijfer vastzetten'} voor ${r.anonymizedName}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (r.textId != null) onOpenAnchorDialog(r.textId, r.anonymizedName, r.grade);
                        }}
                      >
                        {isAnchor ? <Lock className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
                      </button>
                    </div>
                  </TableCell>
                  {hasAnchors && (
                    <TableCell className="text-right font-bold text-lg text-primary">
                      {r.anchoredGrade != null ? formatGrade(r.anchoredGrade) : '–'}
                    </TableCell>
                  )}
                  {showDetails && (
                    <>
                      <TableCell className="text-right font-mono text-sm">{r.theta.toFixed(3)}</TableCell>
                      <TableCell className="text-right font-mono text-sm">{r.standardError.toFixed(3)}</TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        <span className={r.infit != null && (r.infit > 1.3 || r.infit < 0.7) ? 'text-amber-700 dark:text-amber-400 font-medium' : ''}>
                          {r.infit != null ? r.infit.toFixed(2) : '–'}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm">{r.judgementCount}</TableCell>
                    </>
                  )}
                  <TableCell className="hidden sm:table-cell">
                    {reliable}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        <p className="mt-4 text-sm text-muted-foreground">
          De cijfers vergelijken leerlingen met elkaar: de gemiddelde tekst krijgt standaard een 7,0. Met het potlood zet je een cijfer vast.
          Klik op een tekst om de vergelijkingen en opmerkingen te zien, en de tekst zelf als die in de app staat.
        </p>
        <Button variant="ghost" size="sm" onClick={() => setShowDetails(!showDetails)} aria-expanded={showDetails} className="mt-2 -ml-3 text-muted-foreground no-print">
          {showDetails ? <EyeOff className="w-4 h-4 mr-2" /> : <Eye className="w-4 h-4 mr-2" />}
          {showDetails ? 'Verberg achtergrondscores' : 'Toon achtergrondscores'}
        </Button>
        {showDetails && splitHalf && (
          <p className="mt-2 text-sm text-muted-foreground">
            Betrouwbaarheidscoëfficiënt (split-half): <strong>{splitHalf.coefficient.toFixed(2)}</strong>. Vanaf 0,80 is de rangorde stabiel.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
