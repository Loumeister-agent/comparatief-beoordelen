// src/pages/Dashboard.tsx
import { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ArrowDown, Plus, FolderOpen, Search, X } from 'lucide-react';
import { Assignment } from '@/lib/db';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ManageStudentsDialog } from '@/components/ManageStudentsDialog';
import { PerTextDialog } from '@/components/PerTextDialog';
import { SendBackDialog } from '@/components/SendBackDialog';
import { ReceiveChoicesDialog } from '@/components/dashboard/ReceiveChoicesDialog';
import { choicesFile, codeFrom } from '@/lib/choices-link';
import { timeFor, workload } from '@/lib/per-text';
import { AppHeader } from '@/components/AppHeader';
import { AssignmentCard } from '@/components/dashboard/AssignmentCard';
import { KeepNote } from '@/components/dashboard/KeepNote';
import { ShareDialog } from '@/components/dashboard/ShareDialog';
import { TryOut } from '@/components/dashboard/TryOut';
import { useAnswers } from '@/hooks/use-share-link';
import { canShareLink, isShareHash, secretFrom } from '@/lib/share-link';
import { ShareLinkDialog } from '@/components/dashboard/ShareLinkDialog';
import { OpenShared } from '@/components/dashboard/OpenShared';
import { hasRemarks, useDashboardData, type AssignmentStats } from '@/hooks/use-dashboard-data';

// Voorbeeld op het lege startscherm: een klas van 28 in een eerste ronde van 7 keer
const EXAMPLE = workload(28, 7).total;
const NO_STATS: AssignmentStats = { texts: 0, judgements: 0, expected: 0, canContinue: true, shareDone: false, hasOwn: false, choseRevision: false, help: '', reliableTexts: 0, isDone: false, raterCount: 0, notBackedUp: 0, lastJudged: 0 };
// Ook een net geopend bestand van een collega komt bovenaan: dat zet updatedAt
const lastUsed = (a: Assignment, stats: AssignmentStats) => Math.max(stats.lastJudged, +a.createdAt || 0, +a.updatedAt || 0);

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
    shared,
    closeShared,
    handleSendBack,
    handlePractice,
    handleDelete,
    handleDuplicate,
    handleImport,
    openFile,
    markTogether,
    handleAddAnswer,
  } = useDashboardData();
  const answers = useAnswers(assignments);
  const [sharing, setSharing] = useState<{ id: number; title: string; remarks: boolean } | null>(null);
  const share = async (id: number) => {
    if (canShareLink()) setSharing({ id, title: assignments!.find(a => a.id === id)!.title, remarks: await hasRemarks(id) });
    else await handleShare(id);
  };

  // Assignment filter state
  const [assignmentFilter, setAssignmentFilter] = useState('');

  // Edit dialog state
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);
  const [editTitle, setEditTitle] = useState('');

  // Sub-dialog state
  const [managingStudents, setManagingStudents] = useState<{ id: number; title: string } | null>(null);

  const [perTextFor, setPerTextFor] = useState<number | null>(null);
  const [sendingBack, setSendingBack] = useState<number | null>(null);
  const { hash } = useLocation(); // geopend met een link van een collega
  const receivedCode = codeFrom(hash);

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

  const shown = (assignments ?? [])
    .filter(a => !assignmentFilter.trim() || a.title.toLowerCase().includes(assignmentFilter.trim().toLowerCase()))
    .map(assignment => ({ assignment, stats: stats.get(assignment.id!) ?? NO_STATS }))
    .sort((a, b) => lastUsed(b.assignment, b.stats) - lastUsed(a.assignment, a.stats));
  const busy = shown.filter(s => !s.stats.isDone);
  const done = shown.filter(s => s.stats.isDone);

  const doneRef = useRef<HTMLHeadingElement>(null);
  const toDone = () => {
    doneRef.current?.scrollIntoView();
    doneRef.current?.focus({ preventScroll: true });
  };

  const actions = (
    <div className="flex gap-3 flex-wrap">
      <Button size="lg" onClick={() => navigate('/upload')} className="max-sm:w-full">
        <Plus className="w-5 h-5" />
        Nieuwe opdracht
      </Button>
      <Button
        size="lg"
        variant="outline"
        onClick={() => fileInputRef.current?.click()}
        disabled={importing}
        title="Van een collega, of je back-up"
        className="max-sm:w-full"
      >
        <FolderOpen className="w-5 h-5" />
        {importing ? 'Openen...' : 'Bestand openen'}
      </Button>
    </div>
  );
  const linkStyle = "mt-3 min-h-8 rounded-md text-left text-sm font-semibold underline underline-offset-4 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const offerPractice = assignments && !assignments.some(a => a.practice);
  const links = offerPractice && <button type="button" onClick={handlePractice} className={linkStyle}>Probeer het met 12 verzonnen teksten</button>;

  if (isShareHash(hash)) return <OpenShared key={hash} secret={secretFrom(hash)} />;

  return (
    <div className="min-h-screen">
      <AppHeader />
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.csv,.xlsx,.xls"
        className="hidden"
        onChange={handleImport}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pb-12">
        {assignments?.length === 0 && (
          <div className="grid gap-10 lg:gap-14 lg:grid-cols-[5fr_7fr] items-center pt-3 lg:min-h-[calc(100vh-9rem)]">
            <div>
              <h1 className="text-4xl sm:text-5xl font-extrabold leading-none sm:leading-none tracking-tight text-balance">
                Leg twee teksten naast elkaar en kies de betere
              </h1>
              <p className="text-lg leading-snug mt-4 mb-6 max-w-prose">
                Gratis en zonder account. De teksten blijven in je browser tot je ze zelf deelt.
              </p>
              {actions}
              {links}
              <details className="mt-1 max-w-prose text-sm">
                <summary className="min-h-8 w-fit cursor-pointer rounded-md py-1 font-semibold hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  Hoe werkt het en hoeveel tijd kost het?
                </summary>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>Je vergelijkt een aantal keer twee teksten. De app maakt van je keuzes eerst drie groepen. Vergelijk je langer door, dan worden het er vijf (vanaf 10 teksten) en daarna krijg je een rangorde met cijfers.</li>
                  <li>Het is wel werk: een eerste ronde met 28 teksten is {EXAMPLE} keuzes, naar schatting {timeFor(EXAMPLE)}. Je kunt tussendoor stoppen.</li>
                  <li>Het werkt met Word-bestanden, foto's, pdf's en teksten op papier.</li>
                  <li>Kreeg je een bestand van een collega of heb je een back-up? Kies <strong>Bestand openen</strong>.</li>
                </ul>
              </details>
              <details className="max-w-prose text-sm">
                <summary className="min-h-8 w-fit cursor-pointer rounded-md py-1 font-semibold hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  Mis je eerdere opdrachten?
                </summary>
                <p className="mt-2">
                  Ze staan alleen in de browser en op het webadres waar je ze maakte. Open de app daar en kies bij de opdracht <strong>Meer</strong> en dan <strong>Maak back-up</strong>. Dat bestand zet je hier terug met <strong>Bestand openen</strong>.
                </p>
              </details>
            </div>
            <TryOut />
          </div>
        )}

        {assignments && assignments.length > 0 && (
          <>
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-5">
              <h1 className="text-4xl font-extrabold leading-none tracking-tight">Je opdrachten</h1>
              {actions}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              {links || <span />}
              {assignments.length >= 4 && (
                <div className="relative max-sm:w-full sm:mt-3">
                  <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Zoek opdracht…"
                    aria-label="Zoek opdracht"
                    value={assignmentFilter}
                    onChange={(e) => setAssignmentFilter(e.target.value)}
                    className="pl-8 pr-8 h-9 sm:w-56"
                  />
                  {assignmentFilter && (
                    <button
                      onClick={() => setAssignmentFilter('')}
                      aria-label="Zoekveld leegmaken"
                      className="absolute right-1 top-1 p-1.5 text-muted-foreground hover:text-foreground"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
            {[{ title: 'Nog bezig', items: busy }, { title: 'Klaar', items: done }].map(({ title, items }) => items.length > 0 && (
              <section key={title} aria-label={title} className="mb-8">
                {busy.length > 0 && done.length > 0 && (
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 ref={items === done ? doneRef : undefined} tabIndex={-1} className="scroll-mt-4 text-2xl font-extrabold leading-none tracking-tight focus:outline-none">{title}</h2>
                    {/* Op een telefoon staan de kaarten onder elkaar en is 'Klaar' anders ver scrollen */}
                    {items === busy && (
                      <Button variant="outline" size="sm" className="md:hidden" onClick={toDone}>
                        Naar klaar ({done.length})
                        <ArrowDown className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                )}
                <div className="grid gap-5 md:grid-cols-2 items-start">
                  {items.map(({ assignment, stats }) => (
                    <AssignmentCard
                      key={assignment.id}
                      assignment={assignment}
                      stats={stats}
                      onEdit={handleEditClick}
                      onDelete={handleDelete}
                      onDuplicate={handleDuplicate}
                      onExport={handleExport}
                      onShare={share}
                      answers={answers.get(assignment.id!)}
                      onAddAnswer={handleAddAnswer}
                      onSendBack={setSendingBack}
                      onManageStudents={(id, title) => setManagingStudents({ id, title })}
                      onPerText={setPerTextFor}
                    />
                  ))}
                </div>
              </section>
            ))}
            {shown.length === 0 && <p role="status" className="mb-8">Geen opdracht gevonden met "{assignmentFilter.trim()}".</p>}
            <KeepNote />
          </>
        )}
      </main>

      {/* Edit Dialog */}
      <Dialog open={!!editingAssignment} onOpenChange={(open) => !open && setEditingAssignment(null)}>
        <DialogContent aria-describedby={undefined}>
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
        onAddFiles={(id) => navigate(`/upload/${id}`)}
        onOpenChange={(open) => !open && setManagingStudents(null)}
        onUpdate={loadAssignments}
      />

      <PerTextDialog
        assignmentId={perTextFor ?? 0}
        open={perTextFor !== null}
        onOpenChange={(open) => !open && setPerTextFor(null)}
        onSaved={loadAssignments}
      />

      <SendBackDialog assignmentId={sendingBack} onClose={() => setSendingBack(null)} onFile={handleSendBack} />

      <ShareLinkDialog assignment={sharing} onClose={() => setSharing(null)} onShared={markTogether} onFile={handleShare} />
      <ShareDialog shared={shared} onClose={closeShared} />

      {receivedCode !== null && assignments && (
        <ReceiveChoicesDialog
          key={receivedCode}
          code={receivedCode}
          onClose={() => navigate('/', { replace: true })}
          onAdd={async (target) => { await openFile(choicesFile(target), target.assignment.id); }}
        />
      )}
    </div>
  );
};

export default Dashboard;
