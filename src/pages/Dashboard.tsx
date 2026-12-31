// src/pages/Dashboard.tsx
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Plus, FolderOpen, BookOpen, Search, X } from 'lucide-react';
import { Assignment } from '@/lib/db';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ManageStudentsDialog } from '@/components/ManageStudentsDialog';
import { GradingSettingsDialog } from '@/components/GradingSettingsDialog';
import { HeaderNav } from '@/components/HeaderNav';
import { AssignmentCard } from '@/components/dashboard/AssignmentCard';
import { useDashboardData } from '@/hooks/use-dashboard-data';

const Dashboard = () => {
  const navigate = useNavigate();

  const {
    assignments,
    stats,
    importing,
    fileInputRef,
    loadAssignments,
    handleEdit: saveEdit,
    handleExport,
    handleShare,
    handleSendBack,
    handleDelete,
    handleDuplicate,
    handleImport,
  } = useDashboardData();

  // Assignment filter state
  const [assignmentFilter, setAssignmentFilter] = useState('');

  // Edit dialog state
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);
  const [editTitle, setEditTitle] = useState('');

  // Sub-dialog state
  const [managingStudents, setManagingStudents] = useState<{ id: number; title: string } | null>(null);
  const [managingGrading, setManagingGrading] = useState<{ id: number; title: string } | null>(null);

  const handleEditClick = (assignment: Assignment) => {
    setEditingAssignment(assignment);
    setEditTitle(assignment.title);
  };

  const handleSaveEdit = async () => {
    if (!editingAssignment || !editTitle.trim()) return;
    await saveEdit(editingAssignment.id!, editTitle.trim());
    setEditingAssignment(null);
    setEditTitle('');
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8">
          <div className="flex items-start justify-between gap-4 mb-2">
            <h1 className="text-3xl sm:text-4xl font-bold">Vergelijkende beoordeling</h1>
            <HeaderNav />
          </div>
          <p className="text-lg text-muted-foreground mb-6">
            Vergelijk steeds twee leerlingteksten. De app maakt er een rangorde met cijfers van.
          </p>
          <div className="flex gap-3 flex-wrap">
            <Button size="lg" onClick={() => navigate('/upload')}>
              <Plus className="w-5 h-5 mr-2" />
              Nieuwe opdracht
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              aria-describedby="open-help"
            >
              <FolderOpen className="w-5 h-5 mr-2" />
              {importing ? 'Openen...' : 'Bestand openen'}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,.xlsx,.xls"
              className="hidden"
              onChange={handleImport}
            />
          </div>
          <p id="open-help" className="mt-3 text-sm text-muted-foreground">
            Kreeg je een bestand van een collega of heb je een back-up? Kies <strong>Bestand openen</strong>.
          </p>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8">
        {assignments.length === 0 ? (
          <ol className="grid gap-6 sm:grid-cols-3">
            {[
              ['Voeg teksten toe', 'Kies Word-bestanden, of typ alleen namen als de teksten op papier staan.'],
              ['Kies steeds de betere', 'Je ziet twee teksten naast elkaar en klikt op de betere.'],
              ['Bekijk de uitslag', 'Je krijgt een rangorde met cijfers. Die kun je downloaden.'],
            ].map(([step, explanation], i) => (
              <li key={step}>
                <h2 className="font-semibold mb-1">{i + 1}. {step}</h2>
                <p className="text-sm text-muted-foreground">{explanation}</p>
              </li>
            ))}
          </ol>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold">Je opdrachten</h2>
              {assignments.length >= 4 && (
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Zoek opdracht…"
                    value={assignmentFilter}
                    onChange={(e) => setAssignmentFilter(e.target.value)}
                    className="pl-8 h-9 w-56"
                  />
                  {assignmentFilter && (
                    <button
                      onClick={() => setAssignmentFilter('')}
                      aria-label="Zoekveld leegmaken"
                      className="absolute right-2 top-2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="grid gap-4">
              {assignments
                .filter(a => !assignmentFilter.trim() || a.title.toLowerCase().includes(assignmentFilter.trim().toLowerCase()))
                .map((assignment) => (
                <AssignmentCard
                  key={assignment.id}
                  assignment={assignment}
                  stats={stats.get(assignment.id!) || { texts: 0, judgements: 0, reliableTexts: 0, isDone: false, raterCount: 0 }}
                  onEdit={handleEditClick}
                  onDelete={handleDelete}
                  onDuplicate={handleDuplicate}
                  onExport={handleExport}
                  onShare={handleShare}
                  onSendBack={handleSendBack}
                  onManageStudents={(id, title) => setManagingStudents({ id, title })}
                  onManageGrading={(id, title) => setManagingGrading({ id, title })}
                />
              ))}
            </div>
          </div>
        )}

        {/* README Link */}
        <div className="mt-8 text-center">
          <Button
            variant="link"
            onClick={() => navigate('/readme')}
            className="text-muted-foreground"
          >
            <BookOpen className="w-4 h-4 mr-2" />
            Handleiding
          </Button>
        </div>
      </div>

      {/* Edit Dialog */}
      <Dialog open={!!editingAssignment} onOpenChange={(open) => !open && setEditingAssignment(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Titel aanpassen</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="title">Nieuwe titel</Label>
              <Input
                id="title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Voer een nieuwe titel in"
                onKeyDown={(e) => { if (e.key === 'Enter') handleSaveEdit(); }}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingAssignment(null)}>
              Annuleren
            </Button>
            <Button onClick={handleSaveEdit} disabled={!editTitle.trim()}>
              Opslaan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manage Students Dialog */}
      <ManageStudentsDialog
        assignmentId={managingStudents?.id ?? null}
        assignmentTitle={managingStudents?.title ?? ''}
        open={!!managingStudents}
        onOpenChange={(open) => !open && setManagingStudents(null)}
        onUpdate={loadAssignments}
      />

      {/* Grading Settings Dialog */}
      <GradingSettingsDialog
        assignmentId={managingGrading?.id ?? 0}
        assignmentTitle={managingGrading?.title ?? ''}
        open={!!managingGrading}
        onOpenChange={(open) => !open && setManagingGrading(null)}
      />
    </div>
  );
};

export default Dashboard;
