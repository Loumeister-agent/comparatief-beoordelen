import { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FilePlus, Trash2, UserPlus } from 'lucide-react';
import { ADDED_BY_HAND } from '@/lib/constants';
import { textNumber } from '@/lib/document-parser';
import { fileNameOf } from '@/lib/utils';
import { db, Text } from '@/lib/db';
import { namesLeftBehind } from '@/lib/known-names';
import { keepGrades } from '@/lib/keep-grades';
import { keepReceived } from '@/lib/received';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '@/components/ui/scroll-area';

interface ManageStudentsDialogProps {
  assignmentId: number | null;
  assignmentTitle: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdate: () => void;
  onAddFiles: (assignmentId: number) => void;
}

export function ManageStudentsDialog({
  assignmentId,
  assignmentTitle,
  open,
  onOpenChange,
  onUpdate,
  onAddFiles
}: ManageStudentsDialogProps) {
  const { toast } = useToast();
  const [students, setStudents] = useState<Text[]>([]);
  const [newStudentName, setNewStudentName] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(''); // in het venster: een losse melding ligt over de knop Sluiten
  const lastRow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDone('');
    if (open && assignmentId) {
      loadStudents();
    }
  }, [open, assignmentId]);

  // De nieuwe leerling komt onderaan de lijst: breng die in beeld
  useEffect(() => {
    if (done.endsWith('toegevoegd.')) lastRow.current?.scrollIntoView({ block: 'nearest' });
  }, [done, students]);

  const loadStudents = async () => {
    if (!assignmentId) return;
    
    const texts = await db.texts
      .where('assignmentId')
      .equals(assignmentId)
      .toArray();
    
    setStudents(texts);
  };

  const handleAddStudent = async () => {
    if (!assignmentId || !newStudentName.trim()) return;

    setLoading(true);
    try {
      await keepGrades(assignmentId);
      await keepReceived(assignmentId);
      await db.texts.add({
        assignmentId,
        anonymizedName: newStudentName.trim(),
        content: '',
        originalFilename: ADDED_BY_HAND,
        createdAt: new Date()
      });

      setNewStudentName('');
      await loadStudents();
      setDone(`${newStudentName.trim()} is toegevoegd.`);
      onUpdate();
    } catch (error) {
      console.error('Add student error:', error);
      toast({
        title: 'Fout bij toevoegen',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteStudent = async (student: Text) => {
    if (!confirm(`Weet je zeker dat je "${student.anonymizedName}" wilt verwijderen? Alle beoordelingen met deze leerling worden ook verwijderd, met de opmerkingen die daarbij over anderen zijn getypt.`)) {
      return;
    }

    setLoading(true);
    try {
      await keepGrades(student.assignmentId);
      await db.transaction('rw', db.assignments, db.texts, db.judgements, db.assignmentMeta, async () => {
        const texts = await db.texts.where('assignmentId').equals(student.assignmentId).toArray();
        // Verwijder de tekst en alle oordelen erover
        await db.judgements.where('textAId').equals(student.id!).delete();
        await db.judgements.where('textBId').equals(student.id!).delete();
        await db.texts.delete(student.id!);

        // Een naam die nog in een opmerking, tekst, afspraak of lespunt staat, blijft afgedekt
        const { names, afspraak, lastNumber = 0 } = (await db.assignments.get(student.assignmentId)) ?? {};
        const judgements = await db.judgements.where('assignmentId').equals(student.assignmentId).toArray();
        const lessonPoint = (await db.assignmentMeta.get(student.assignmentId))?.lessonPoint;
        const rest = texts.filter(t => t.id !== student.id);
        const left = namesLeftBehind(texts, rest, names, [...rest.flatMap(t => [t.content, ...(t.remarks ?? []).map(r => r.text)]), ...judgements.flatMap(j => [j.comment, j.commentA, j.commentB]), afspraak, lessonPoint]);
        // Dit nummer komt niet terug
        await db.assignments.update(student.assignmentId, { lastNumber: Math.max(lastNumber, textNumber(student.anonymizedName)) });
        if (left.length > 0) await db.assignments.update(student.assignmentId, { names: [...names ?? [], ...left] });
      });

      await loadStudents();
      setDone(`${student.anonymizedName} is verwijderd.`);
      onUpdate();
    } catch (error) {
      console.error('Delete student error:', error);
      toast({
        title: 'Fout bij verwijderen',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  // Alles op papier: dan zijn er alleen namen en valt er geen bestand te kiezen
  const withFiles = students.some(s => s.content || s.pages?.length);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Leerlingbeheer - {assignmentTitle}</DialogTitle>
          <DialogDescription>De uitslag vergelijkt de leerlingen met elkaar. Voeg je iemand toe of verwijder je iemand, dan kan die van de anderen ook verschuiven.</DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          {/* Toevoegen sectie */}
          <div className="space-y-2 p-4 border rounded-lg bg-muted/50">
            {withFiles && (
              <div className="space-y-2 pb-3">
                <p className="text-sm font-medium">Nieuwe leerling toevoegen</p>
                <Button onClick={() => onAddFiles(assignmentId!)}>
                  <FilePlus className="w-4 h-4 mr-2" />
                  Kies Word, foto of pdf
                </Button>
                <p className="text-sm text-muted-foreground">De tekst krijgt een nummer, net als de andere.</p>
              </div>
            )}
            <Label htmlFor="new-student">{withFiles ? 'Of typ een naam, voor een tekst op papier' : 'Nieuwe leerling toevoegen'}</Label>
            <div className="flex gap-2">
              <Input
                id="new-student"
                value={newStudentName}
                onChange={(e) => setNewStudentName(e.target.value)}
                placeholder="Naam van leerling"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleAddStudent();
                  }
                }}
                disabled={loading}
              />
              <Button
                onClick={handleAddStudent}
                disabled={!newStudentName.trim() || loading}
              >
                <UserPlus className="w-4 h-4 mr-2" />
                Toevoegen
              </Button>
            </div>
            {withFiles && <p className="text-sm text-muted-foreground">Let op: deze naam zie je bij het vergelijken.</p>}
            <p role="status" className="min-h-5 text-sm [overflow-wrap:anywhere]">{done}</p>
          </div>

          {/* Lijst van leerlingen */}
          <div className="space-y-2">
            <Label>Huidige leerlingen ({students.length})</Label>
            <ScrollArea className="h-[min(300px,25vh)] border rounded-lg p-4">
              {students.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Nog geen leerlingen
                </p>
              ) : (
                <div className="space-y-2">
                  {students.map((student, i) => (
                    <div
                      key={student.id}
                      ref={i === students.length - 1 ? lastRow : undefined}
                      className="scroll-mb-28 flex items-center justify-between p-2 hover:bg-muted rounded-lg"
                    >
                      <div className="flex-1">
                        <p className="font-medium">{student.anonymizedName}</p>
                        <p className="text-xs text-muted-foreground">{fileNameOf(student)}</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteStudent(student)}
                        disabled={loading}
                        aria-label={`${student.anonymizedName} verwijderen`}
                      >
                        <Trash2 className="w-4 h-4 text-destructive dark:text-red-400" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </div>
        </div>

        {/* Op een laag scherm past het venster niet: de knop blijft dan onderin staan */}
        <DialogFooter className="sticky -bottom-6 -mx-6 -mb-6 bg-background px-6 pb-6 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Sluiten
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
