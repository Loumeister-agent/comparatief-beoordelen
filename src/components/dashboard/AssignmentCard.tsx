// src/components/dashboard/AssignmentCard.tsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, BarChart3, Trash2, Pencil, Download, Users, Settings, UserCheck, Copy, Send, Share2, ChevronDown, ChevronUp } from "lucide-react";
import { isReceived } from "@/lib/shared-file";
import type { Assignment } from "@/lib/db";
import type { AssignmentStats } from "@/hooks/use-dashboard-data";

interface AssignmentCardProps {
  assignment: Assignment;
  stats: AssignmentStats;
  onEdit: (assignment: Assignment) => void;
  onDelete: (id: number, title: string) => void;
  onDuplicate: (id: number, title: string) => void;
  onExport: (id: number, title: string) => void;
  onShare: (id: number) => void;
  onSendBack: (id: number) => void;
  onManageStudents: (id: number, title: string) => void;
  onManageGrading: (id: number, title: string) => void;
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
}: AssignmentCardProps) {
  const navigate = useNavigate();
  const [moreOpen, setMoreOpen] = useState(false);
  const isDone = stats.judgements > 0 && stats.reliableTexts === stats.texts;

  return (
    <Card className="hover:shadow-lg transition-shadow border-l-[3px] border-l-primary/40">
      <CardHeader>
        <CardTitle className="text-xl">{assignment.title}</CardTitle>
        {/* 'Algemeen' is de standaardwaarde als er geen genre is ingevuld */}
        {assignment.genre !== 'Algemeen' && <CardDescription>{assignment.genre}</CardDescription>}
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-2 flex-wrap mb-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-1.5 bg-muted/60 rounded px-2 py-0.5">
            <FileText className="w-3.5 h-3.5" />
            <span>{stats.texts} teksten</span>
          </div>
          <div className="flex items-center gap-1.5 bg-muted/60 rounded px-2 py-0.5">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{stats.judgements} vergelijkingen</span>
          </div>
          {stats.judgements > 0 && (
            <div className="flex items-center gap-1.5 bg-muted/60 rounded px-2 py-0.5">
              <span>{stats.reliableTexts} van de {stats.texts} teksten vaak genoeg vergeleken</span>
            </div>
          )}
          {stats.raterCount > 1 && (
            <div className="flex items-center gap-1.5 bg-muted/60 rounded px-2 py-0.5">
              <UserCheck className="w-3.5 h-3.5" />
              <span>{stats.raterCount} beoordelaars</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant={isDone ? 'outline' : 'default'} onClick={() => navigate(`/compare/${assignment.id}`)}>
            {stats.judgements > 0 ? 'Ga verder' : 'Start met vergelijken'}
          </Button>
          {stats.judgements > 0 && (
            <Button variant={isDone ? 'default' : 'outline'} onClick={() => navigate(`/results/${assignment.id}`)}>
              Resultaten
            </Button>
          )}
          {stats.judgements > 0 && isReceived(assignment.id!) ? (
            <Button variant="outline" onClick={() => onSendBack(assignment.id!)}>
              <Send className="w-4 h-4 mr-2" />
              Stuur terug
            </Button>
          ) : (
            <Button variant="outline" onClick={() => onShare(assignment.id!)}>
              <Share2 className="w-4 h-4 mr-2" />
              Deel met collega
            </Button>
          )}
          <Button variant="ghost" onClick={() => setMoreOpen(!moreOpen)} aria-expanded={moreOpen}>
            Meer
            {moreOpen ? <ChevronUp className="w-4 h-4 ml-2" /> : <ChevronDown className="w-4 h-4 ml-2" />}
          </Button>
        </div>

        {moreOpen && (
          <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t">
            <Button variant="ghost" size="sm" onClick={() => onEdit(assignment)}>
              <Pencil className="w-4 h-4 mr-2" />
              Titel aanpassen
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onManageStudents(assignment.id!, assignment.title)}>
              <Users className="w-4 h-4 mr-2" />
              Leerlingbeheer
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onManageGrading(assignment.id!, assignment.title)}>
              <Settings className="w-4 h-4 mr-2" />
              Cijferinstellingen
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onExport(assignment.id!, assignment.title)}>
              <Download className="w-4 h-4 mr-2" />
              Maak back-up
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onDuplicate(assignment.id!, assignment.title)}>
              <Copy className="w-4 h-4 mr-2" />
              Kopieer opdracht
            </Button>
            <Button variant="ghost" size="sm" className="text-destructive dark:text-red-400" onClick={() => onDelete(assignment.id!, assignment.title)}>
              <Trash2 className="w-4 h-4 mr-2" />
              Verwijder opdracht
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
