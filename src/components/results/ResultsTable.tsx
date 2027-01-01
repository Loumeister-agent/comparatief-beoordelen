// src/components/results/ResultsTable.tsx
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Eye, EyeOff, ArrowUpDown, ArrowUp, ArrowDown, Lock, MessageSquare, HelpCircle, Pencil, Search } from "lucide-react";
import { type ExportData, hasResult } from "@/lib/export";
import type { Anchor as AnchorType } from "@/lib/db";
import type { SplitHalfResult } from "@/lib/split-half";
import { fitAnchors } from "@/lib/anchor-grading";
import type { GradingConfig } from "@/hooks/use-results-data";
import { gradePosition, gradeRange } from "@/lib/grade-line";
import { fileNameOf, formatGrade } from "@/lib/utils";

interface ResultsTableProps {
  results: ExportData[];
  anchors: AnchorType[];
  splitHalf: SplitHalfResult | null;
  gradingConfig: GradingConfig;
  onSelectStudent: (student: ExportData) => void;
  onOpenAnchorDialog: (textId: number, name: string, currentGrade?: number) => void;
}

type SortColumn = 'rank' | 'name';
type SortDirection = 'asc' | 'desc';

// Korte vorm op het scherm; de exports houden de volledige tekst
const RELIABLE_SHORT: Record<string, string> = {
  "Vaak genoeg vergeleken": "Ja",
  "Nog enkele vergelijkingen nodig": "Bijna",
};

export function ResultsTable({ results, anchors, splitHalf, gradingConfig, onSelectStudent, onOpenAnchorDialog }: ResultsTableProps) {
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
    if (!hasResult(a) || !hasResult(b)) return Number(hasResult(b)) - Number(hasResult(a)); // altijd onderaan
    const comparison = a.rank - b.rank;
    return sortDirection === 'asc' ? comparison : -comparison;
  });

  const hasAnchors = results.some(r => hasResult(r) && anchors.some(a => a.textId === r.textId));

  // Geldt voor alle teksten hetzelfde, dan één melding in plaats van een kolom vol herhaling
  const reliableOf = (r: ExportData) => RELIABLE_SHORT[r.reliability] ?? 'Nog niet';
  const allSame = new Set(results.map(reliableOf)).size === 1 ? reliableOf(results[0]) : null;
  const groupDone = results.every(r => r.reliability === "Vaak genoeg vergeleken");

  // Dezelfde lijn als boven de tabel; de veeg is één standaardfout naar elke kant, omgerekend naar cijfers
  const compared = results.filter(hasResult);
  const range = gradeRange(compared.map(r => r.anchoredGrade ?? r.grade));
  const slope = Math.abs(
    fitAnchors(compared.map(r => ({ textId: r.textId!, theta: r.theta })), anchors, gradingConfig)?.b
      ?? gradingConfig.scale / gradingConfig.sigma,
  );
  const place = (r: ExportData) => {
    if (!hasResult(r)) return <span className="text-sm text-muted-foreground">{r.reliability}</span>;
    const grade = r.anchoredGrade ?? r.grade;
    const from = gradePosition(grade - slope * r.standardError, range);
    const to = gradePosition(grade + slope * r.standardError, range);
    return (
      <div className="relative h-5 min-w-24" aria-hidden="true">
        <div className="absolute inset-x-0 top-1/2 border-t" />
        <div className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-smear [print-color-adjust:exact]" style={{ left: `${from}%`, width: `${to - from}%` }} />
        <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary [print-color-adjust:exact]" style={{ left: `${gradePosition(grade, range)}%` }} />
      </div>
    );
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="font-extrabold tracking-normal">Rangorde</CardTitle>
          {allSame && (
            <p className="mt-1.5 text-sm text-muted-foreground">
              {allSame === 'Ja' ? 'Alle teksten zijn vaak genoeg vergeleken voor het doel van deze opdracht.'
                : allSame === 'Bijna' ? 'Alle teksten zijn bijna vaak genoeg vergeleken.'
                : 'Nog geen enkele tekst is vaak genoeg vergeleken.'}
            </p>
          )}
        </div>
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
      <CardContent className="max-sm:px-3">
        <Table className="text-base max-lg:[&_td]:px-2 max-lg:[&_th]:px-2">
          <TableHeader>
            <TableRow>
              {sortHeader('rank', 'Rang', 'w-16 sm:w-20')}
              {sortHeader('name', 'Tekst')}
              <TableHead className="hidden md:table-cell">Label</TableHead>
              {!showDetails && <TableHead className="hidden sm:table-cell w-[28%]">Plek</TableHead>}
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
                          <p className="max-w-xs">Standaardfout: hoe zeker de score is. Lager = zekerder.</p>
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
              {!allSame && <TableHead className="hidden sm:table-cell">Genoeg vergeleken</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedResults.map((r) => {
              const isAnchor = anchors.some(a => a.textId === r.textId);
              const reliable = reliableOf(r);
              return (
                <TableRow key={r.textId} className="cursor-pointer hover:bg-muted/50" onClick={() => onSelectStudent(r)}>
                  <TableCell className="font-extrabold text-xl">{r.rank ?? '–'}</TableCell>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="min-w-16 sm:min-w-32 text-left underline-offset-4 hover:underline"
                        onClick={(e) => { e.stopPropagation(); onSelectStudent(r); }}
                      >
                        {r.anonymizedName}
                      </button>
                      {r.comments && <MessageSquare className="w-4 h-4 shrink-0 text-muted-foreground" aria-label="Met opmerkingen" />}
                    </div>
                    {fileNameOf(r) && (
                      <div className="text-xs font-normal text-muted-foreground [overflow-wrap:anywhere]">{fileNameOf(r)}</div>
                    )}
                    {!allSame && <div className="sm:hidden text-xs font-normal text-muted-foreground">Genoeg vergeleken: {reliable.toLowerCase()}</div>}
                    <div className={hasResult(r) || !showDetails ? "sm:hidden mt-1" : "mt-1"}>{place(r)}</div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {r.label ?? '–'}
                  </TableCell>
                  {!showDetails && <TableCell className="hidden sm:table-cell">{place(r)}</TableCell>}
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <span className={`font-extrabold text-xl lining-nums tabular-nums ${hasAnchors ? 'text-muted-foreground' : ''}`}>
                        {hasResult(r) ? formatGrade(r.grade) : '–'}
                      </span>
                      {(hasResult(r) || isAnchor) && <button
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
                      </button>}
                    </div>
                  </TableCell>
                  {hasAnchors && (
                    <TableCell className="text-right font-extrabold text-xl lining-nums tabular-nums">
                      {r.anchoredGrade != null ? formatGrade(r.anchoredGrade) : '–'}
                    </TableCell>
                  )}
                  {showDetails && (
                    <>
                      <TableCell className="text-right font-mono text-sm">{r.theta?.toFixed(3) ?? '–'}</TableCell>
                      <TableCell className="text-right font-mono text-sm">{r.standardError?.toFixed(3) ?? '–'}</TableCell>
                      <TableCell className="text-right font-mono text-sm">
                        <span className={r.infit != null && (r.infit > 1.3 || r.infit < 0.7) ? 'text-amber-700 dark:text-amber-400 font-medium' : ''}>
                          {r.infit != null ? r.infit.toFixed(2) : '–'}
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm">{r.judgementCount}</TableCell>
                    </>
                  )}
                  {!allSame && (
                    <TableCell className="hidden sm:table-cell">
                      {reliable}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>

        <p className="mt-4 text-sm text-muted-foreground">
          De cijfers vergelijken leerlingen met elkaar: de gemiddelde tekst krijgt een {formatGrade(gradingConfig.base)}. Hoe breder de veeg om de stip, hoe meer het cijfer nog kan verschuiven. Met het potlood zet je een cijfer vast.
          Klik op een tekst om de vergelijkingen en opmerkingen te zien, en de tekst zelf als die in de app staat.
        </p>
        <Button variant="ghost" size="sm" onClick={() => setShowDetails(!showDetails)} aria-expanded={showDetails} className="mt-2 -ml-3 text-muted-foreground no-print">
          {showDetails ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          {showDetails ? 'Verberg achtergrondscores' : 'Toon achtergrondscores'}
        </Button>
        {showDetails && splitHalf && (
          <p className="mt-2 text-sm text-muted-foreground">
            Betrouwbaarheidscoëfficiënt (split-half): <strong>{splitHalf.coefficient.toFixed(2).replace('.', ',')}</strong>.{' '}
            {groupDone
              ? 'Hoe dichter bij 1, hoe beter de keuzes bij elkaar passen. Vergeleek één persoon, dan zegt dit niets over wat een collega zou kiezen.'
              : 'Er is nog niet genoeg vergeleken. Daarom zegt dit getal nog niet of de rangorde stabiel is, ook niet als het hoog is.'}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
