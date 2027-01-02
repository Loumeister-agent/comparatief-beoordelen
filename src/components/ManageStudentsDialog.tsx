import { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FilePlus, Trash2, UserPlus } from 'lucide-react';
import { ADDED_BY_HAND } from '@/lib/constants';
import { textNumber } from '@/lib/document-parser';
import { fileNameOf, isTypedName } from '@/lib/utils';
import { db, Text } from '@/lib/db';
import { hasName, isStudentName, knownNames, namesInFileName, namesLeftBehind, titleWords } from '@/lib/known-names';
import { keepGrades } from '@/lib/keep-grades';
import { getReceived, keepReceived } from '@/lib/received';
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

/**
 * Elke eigen tekst met een bestandsnaam. Een tekst van een collega (zonder bestandsnaam, of uit een ouder deelbestand met
 * een naam) krijgt geen veld: een gok zou via "Stuur terug" bij de ander terechtkomen.
 */
const canName = (t: Text, received: number[]) => !!(t.content || t.pages?.length) && !!fileNameOf(t) &&
  (!received.includes(new Date(t.createdAt).getTime()) || isTypedName(t.originalFilename) || !hasName(t.originalFilename));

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
  const [names, setNames] = useState(new Map<number, string>()); // getypt en nog niet bewaard
  const [done, setDone] = useState(''); // in het venster: een losse melding ligt over de knop Sluiten
  const [received, setReceived] = useState<number[]>([]); // uploadtijden van teksten van een collega
  const titles = useRef(new Set<string>()); // gemeten bij het openen: na het typen van de namen is de titel niet meer te herkennen
  const lastRow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDone('');
    setNames(new Map());
    if (open && assignmentId) {
      titles.current = new Set(); // niet bij sluiten: dan wordt de laatste naam nog bewaard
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
    
    setReceived((await getReceived(assignmentId))?.times ?? []);
    titles.current = new Set([...titles.current, ...titleWords(texts)]);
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

  /** Namen die nog in een opmerking of tekst staan, blijven afgedekt als de bestandsnaam verdwijnt */
  const keepCovered = async (id: number, before: Text[], after: Text[], replaced?: string) => {
    const { names: shared } = (await db.assignments.get(id)) ?? {};
    const judgements = await db.judgements.where('assignmentId').equals(id).toArray();
    const left = namesLeftBehind(before, after, shared, [...after.flatMap(t => [t.content, t.revision?.content, ...(t.remarks ?? []).map(r => r.text)]), ...judgements.flatMap(j => [j.comment, j.commentA, j.commentB])]);
    // Een naam uit een vervangen bestandsnaam kan later nog in een opmerking komen
    const known = knownNames(after, shared);
    if (replaced) left.push(...namesInFileName(replaced, after).filter(n => !known.has(n) && !left.includes(n)));
    const keep = left.filter(n => !titles.current.has(n));
    if (keep.length > 0) await db.assignments.update(id, { names: [...shared ?? [], ...keep] });
  };

  const saveName = async (student: Text) => {
    const name = names.get(student.id!)?.trim();
    if (!name) setNames(prev => { const next = new Map(prev); next.delete(student.id!); return next; }); // leeg: de oude naam komt terug
    if (!name || name === fileNameOf(student)) return;
    try {
      await db.transaction('rw', db.assignments, db.texts, db.judgements, async () => {
        const before = await db.texts.where('assignmentId').equals(student.assignmentId).toArray();
        await db.texts.update(student.id!, { originalFilename: name });
        // Woorden uit de naam van een foto hoeven niet afgedekt te blijven
        const old = student.originalFilename;
        if (isTypedName(old) || isStudentName(old)) await keepCovered(student.assignmentId, before, before.map(t => t.id === student.id ? { ...t, originalFilename: name } : t), isTypedName(old) ? undefined : old);
      });
      setStudents(prev => prev.map(s => s.id === student.id ? { ...s, originalFilename: name } : s));
    } catch (error) {
      console.error('Name error:', error);
      toast({ title: 'De naam is niet bewaard', variant: 'destructive' });
    }
  };

  // Sluiten met Escape haalt het veld weg voordat het zijn focus verliest
  const handleOpenChange = (next: boolean) => {
    if (!next) for (const student of students) void saveName(student);
    onOpenChange(next);
  };

  const handleDeleteStudent = async (student: Text) => {
    if (!confirm(`Weet je zeker dat je "${student.anonymizedName}" wilt verwijderen? Alle beoordelingen met deze leerling worden ook verwijderd, met de opmerkingen die daarbij over anderen zijn getypt.`)) {
      return;
    }

    setLoading(true);
    try {
      await keepGrades(student.assignmentId);
      await db.transaction('rw', db.assignments, db.texts, db.judgements, async () => {
        const texts = await db.texts.where('assignmentId').equals(student.assignmentId).toArray();
        // Verwijder de tekst en alle oordelen erover
        await db.judgements.where('textAId').equals(student.id!).delete();
        await db.judgements.where('textBId').equals(student.id!).delete();
        await db.texts.delete(student.id!);

        await keepCovered(student.assignmentId, texts, texts.filter(t => t.id !== student.id));
        const { lastNumber = 0 } = (await db.assignments.get(student.assignmentId)) ?? {};
        // Dit nummer komt niet terug
        await db.assignments.update(student.assignmentId, { lastNumber: Math.max(lastNumber, textNumber(student.anonymizedName)) });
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
    <Dialog open={open} onOpenChange={handleOpenChange}>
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
            {students.some(s => canName(s, received)) && <p className="text-sm text-muted-foreground">Typ bij een tekst de naam van de leerling. Die zie je bij de uitslag, niet bij het vergelijken.</p>}
            <ScrollArea className="h-[min(420px,50vh)] border rounded-lg p-4">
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
                        {canName(student, received) ? (
                          <Input
                            value={names.get(student.id!) ?? fileNameOf(student)}
                            onChange={(e) => setNames(prev => new Map(prev).set(student.id!, e.target.value))}
                            onBlur={() => void saveName(student)}
                            placeholder="Naam van de leerling"
                            aria-label={`Naam bij ${student.anonymizedName}`}
                            className="mt-1 h-9"
                          />
                        ) : <p className="text-xs text-muted-foreground">{fileNameOf(student)}</p>}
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
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Sluiten
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
