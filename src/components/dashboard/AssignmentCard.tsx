// src/components/dashboard/AssignmentCard.tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Trash2, Pencil, Download, Users, Settings, SlidersHorizontal, Copy, Send, Share2, ChevronDown, ChevronUp } from "lucide-react";
import { Krul } from "@/components/Krul";
import { isReceived } from "@/lib/shared-file";
import { BackupNote } from "@/components/BackupNote";
import { timeFor } from "@/lib/per-text";
import { comparisonCount } from "@/lib/utils";
import type { Assignment } from "@/lib/db";
import type { AssignmentStats } from "@/hooks/use-dashboard-data";

interface AssignmentCardProps {
  assignment: Assignment;
  stats: AssignmentStats;
  onEdit: (assignment: Assignment) => void;
  onDelete: (id: number, title: string) => void;
  onDuplicate: (id: number, title: string) => void;
  onExport: (id: number) => void;
  onShare: (id: number) => void;
  onSendBack: (id: number) => void;
  onManageStudents: (id: number, title: string) => void;
  onManageGrading: (id: number, title: string) => void;
  onPerText: (id: number) => void;
}

export function AssignmentCard({
  assignment,
  stats,
  onEdit,
  onDelete,
  onDuplicate,
  onExport,
  onShare,
  onSendBack,
  onManageStudents,
  onManageGrading,
  onPerText,
}: AssignmentCardProps) {
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);
  const { isDone } = stats;
  const started = stats.judgements > 0;
  const canCompare = stats.canContinue || !started;
  const left = stats.canContinue ? stats.expected - stats.judgements : 0;
  const sendBack = (started || stats.choseRevision) && isReceived(assignment.id!);

  return (
    <Card className="relative">
      {isDone && <Krul className="absolute right-5 top-4 h-14" />}
      <CardHeader className={isDone ? "pr-20" : ""}>
        <CardTitle className="font-extrabold tracking-normal [overflow-wrap:anywhere]">{assignment.title}</CardTitle>
        {/* 'Algemeen' is de standaardwaarde als er geen genre is ingevuld */}
        {assignment.genre !== 'Algemeen' && <CardDescription>{assignment.genre}</CardDescription>}
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground">
          {stats.texts} teksten · {comparisonCount(stats.judgements, stats.expected)}
          {stats.raterCount > 1 && ` · ${stats.raterCount} beoordelaars`}
          {started && left > 0 && <span className="block font-medium text-foreground">Nog ca. {left} {left === 1 ? 'keuze' : 'keuzes'}{stats.raterCount > 1 && ' voor jou'}, naar schatting {timeFor(left)}</span>}
          {stats.reliableTexts > 0 && <span className="block">{stats.reliableTexts} van de {stats.texts} teksten vaak genoeg vergeleken</span>}
          {!canCompare && !isDone && <span className="block">{stats.shareDone ? 'Jouw deel is klaar.' : 'Nog niet genoeg vergeleken.'} {stats.help}</span>}
        </p>
        {/* Geen volle balk als jij klaar bent maar er nog niet genoeg is vergeleken */}
        {(canCompare || isDone) && <div className="mt-4 h-1 rounded-full bg-border" aria-hidden="true">
          <div className="h-full rounded-full bg-primary" style={{ width: `${stats.expected ? Math.min((stats.judgements / stats.expected) * 100, 100) : 0}%` }} />
        </div>}

        <div className="flex flex-wrap gap-2 mt-5">
          {canCompare && (
            <Button onClick={() => navigate(`/compare/${assignment.id}`)}>
              {started ? 'Ga verder' : 'Start met vergelijken'}
            </Button>
          )}
          {started && (
            <Button variant={canCompare || sendBack ? 'outline' : 'default'} onClick={() => navigate(`/results/${assignment.id}`)}>
              Resultaten
            </Button>
          )}
          {!canCompare && stats.hasOwn && (
            <Button variant="outline" onClick={() => navigate(`/compare/${assignment.id}?oordelen`)}>
              Mijn oordelen
            </Button>
          )}
          {sendBack ? (
            <Button variant={canCompare ? 'outline' : 'default'} onClick={() => onSendBack(assignment.id!)}>
              <Send className="w-4 h-4" />
              Stuur terug
            </Button>
          ) : (
            <Button variant="outline" onClick={() => onShare(assignment.id!)}>
              <Share2 className="w-4 h-4" />
              Deel met collega
            </Button>
          )}
          <Button variant="ghost" onClick={() => setMoreOpen(!moreOpen)} aria-expanded={moreOpen}>
            Meer
            {moreOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </Button>
        </div>

        {stats.notBackedUp > 0 && <div className="mt-4"><BackupNote count={stats.notBackedUp} onSave={() => onExport(assignment.id!)} /></div>}

        {moreOpen && (
          <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t">
            <Button variant="ghost" size="sm" onClick={() => onEdit(assignment)}>
              <Pencil className="w-4 h-4" />
              Titel aanpassen
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onManageStudents(assignment.id!, assignment.title)}>
              <Users className="w-4 h-4" />
              Leerlingbeheer
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onPerText(assignment.id!)}>
              <SlidersHorizontal className="w-4 h-4" />
              Aantal vergelijkingen
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onManageGrading(assignment.id!, assignment.title)}>
              <Settings className="w-4 h-4" />
              Cijferinstellingen
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onExport(assignment.id!)}>
              <Download className="w-4 h-4" />
              Maak back-up
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onDuplicate(assignment.id!, assignment.title)}>
              <Copy className="w-4 h-4" />
              Kopieer opdracht
            </Button>
            <Button variant="ghost" size="sm" className="text-destructive dark:text-red-400" onClick={() => onDelete(assignment.id!, assignment.title)}>
              <Trash2 className="w-4 h-4" />
              Verwijder opdracht
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
