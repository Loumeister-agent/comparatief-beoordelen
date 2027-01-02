import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { hasBody, TextBody } from '@/components/compare/TextCard';
import { db, type Text } from '@/lib/db';
import { getEffectiveJudgements, getOwnJudgements } from '@/lib/effective-judgements';
import { getCountedJudgements } from '@/lib/reliability-status';
import { studentLabel } from '@/lib/known-names';
import { OTHERS_HIDDEN } from '@/lib/remarks';
import { CheckCircle, XCircle, Equal } from 'lucide-react';

interface StudentDetailsDialogProps {
  textId: number | null;
  studentName: string;
  assignmentId: number;
  practice?: boolean; // voorbeeldkeuzes zijn geen eindoordeel van een overleg
  mayRead: (raterId?: string) => boolean; // opmerkingen van een ander pas na de eigen ronde
  othersHidden?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface JudgementDetail {
  id: number;
  opponent: string;
  winner: 'student' | 'opponent' | 'tie';
  createdAt: Date;
  comment?: string;
  commentStudent?: string;
  commentOpponent?: string;
  raterId?: string;
  raterName?: string;
  isFinal?: boolean;
  overruled: boolean; // vervangen door een eindoordeel
}

export function StudentDetailsDialog({
  textId,
  studentName,
  assignmentId,
  practice,
  mayRead,
  othersHidden,
  open,
  onOpenChange
}: StudentDetailsDialogProps) {
  const [judgements, setJudgements] = useState<JudgementDetail[]>([]);
  const [text, setText] = useState<Text>();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ wins: 0, losses: 0, ties: 0 });
  const [comparisonCount, setComparisonCount] = useState(0);
  const [hasMultipleRaters, setMultipleRaters] = useState(false);

  useEffect(() => {
    if (open && textId != null && assignmentId) {
      loadJudgements();
    }
  }, [open, textId, assignmentId]);

  const loadJudgements = async () => {
    setLoading(true);
    try {
      // Get all judgements involving this student
      const allJudgements = (await db.judgements
        .where('assignmentId')
        .equals(assignmentId)
        .toArray()).filter(j => j.textAId === textId || j.textBId === textId);
      const effective = new Set(getEffectiveJudgements(allJudgements));
      const studentJudgements = new Set([...effective, ...getOwnJudgements(allJudgements)]);

      // Get all texts to map IDs to names
      const allTexts = await db.texts
        .where('assignmentId')
        .equals(assignmentId)
        .toArray();

      setText(allTexts.find(t => t.id === textId));
      const textMap = new Map(allTexts.map(t => [t.id!, studentLabel(t)]));

      // Process judgements
      const details: JudgementDetail[] = [];
      let wins = 0;
      let losses = 0;
      let ties = 0;

      for (const j of studentJudgements) {
        const isStudentA = j.textAId === textId;
        const opponentId = isStudentA ? j.textBId : j.textAId;
        const opponent = textMap.get(opponentId) || 'Onbekend';

        let winner: 'student' | 'opponent' | 'tie';
        if (j.winner === 'EQUAL') {
          winner = 'tie';
        } else if ((isStudentA && j.winner === 'A') || (!isStudentA && j.winner === 'B')) {
          winner = 'student';
        } else {
          winner = 'opponent';
        }
        const overruled = !effective.has(j);
        if (!overruled) {
          if (winner === 'tie') ties++;
          else if (winner === 'student') wins++;
          else losses++;
        }

        // Bepaal welke comment bij welke student hoort
        const commentStudent = isStudentA ? j.commentA : j.commentB;
        const commentOpponent = isStudentA ? j.commentB : j.commentA;

        details.push({
          id: j.id!,
          opponent,
          winner,
          createdAt: j.createdAt,
          comment: j.comment, // Oude algemene comment (backwards compatibility)
          commentStudent,
          commentOpponent,
          raterId: j.raterId,
          raterName: j.raterName || undefined,
          isFinal: j.isFinal,
          overruled,
        });
      }

      // Sort by date (newest first)
      details.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

      setJudgements(details);
      setStats({ wins, losses, ties });
      setComparisonCount(getCountedJudgements(allJudgements).length);
      setMultipleRaters(new Set(details.map(d => d.raterName).filter(Boolean)).size > 1);
    } catch (error) {
      console.error('Error loading judgements:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="text-xl">{studentName}</DialogTitle>
          <DialogDescription>
            {loading ? 'Laden...' : `${stats.wins} keer gekozen, ${stats.losses} keer niet gekozen en ${stats.ties} keer gelijkwaardig.`}
          </DialogDescription>
        </DialogHeader>

        {!loading && (
          <div className="space-y-6 overflow-y-auto flex-1 min-h-0 more-below" tabIndex={0}>
            {text && hasBody(text) && (
              <div className="border rounded-lg p-4">
                <TextBody text={text} />
              </div>
            )}

            {othersHidden && <p className="text-sm text-muted-foreground">{OTHERS_HIDDEN}</p>}

            {text?.remarks?.filter(r => r.text.trim() && mayRead(r.raterId)).map(r => (
              <div key={r.id} className="p-3 bg-secondary/10 rounded-lg text-sm">
                <div className="font-medium text-xs text-muted-foreground mb-1">Opmerking{r.raterName && hasMultipleRaters ? ` van ${r.raterName}` : ''}:</div>
                <div className="whitespace-pre-line [overflow-wrap:anywhere]">{r.text}</div>
              </div>
            ))}

            {/* Judgements List */}
            <div>
              <h3 className="font-semibold mb-3">Vergelijkingen ({comparisonCount})</h3>
              <div className="space-y-2">
                {judgements.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    Nog geen vergelijkingen
                  </p>
                ) : (
                  judgements.map((j) => (
                    <div key={j.id} className="space-y-2">
                      <div className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50 transition-colors">
                        <div className="flex items-center gap-3 flex-1">
                          <div className="flex items-center justify-center w-8 h-8 rounded-full bg-muted">
                            {j.winner === 'student' && <CheckCircle className="w-4 h-4 text-secondary" />}
                            {j.winner === 'opponent' && <XCircle className="w-4 h-4 text-muted-foreground" />}
                            {j.winner === 'tie' && <Equal className="w-4 h-4 text-muted-foreground" />}
                          </div>
                          <div className="flex-1">
                            <div className="font-medium">Vergeleken met {j.opponent}</div>
                            <div className="text-xs text-muted-foreground">
                              {j.createdAt.toLocaleDateString('nl-NL', {
                                day: 'numeric',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                              {j.raterName && hasMultipleRaters && (
                                <span className="ml-2 text-primary">• {j.raterName}</span>
                              )}
                              {j.isFinal && !practice && <span className="ml-2 font-semibold text-foreground">• Eindoordeel</span>}
                              {j.overruled && <span className="ml-2">• Voor de rangorde telt het eindoordeel</span>}
                            </div>
                          </div>
                        </div>
                        <Badge variant="outline">
                          {j.winner === 'student' && 'Gekozen'}
                          {j.winner === 'opponent' && 'Niet gekozen'}
                          {j.winner === 'tie' && 'Gelijkwaardig'}
                        </Badge>
                      </div>
                      {mayRead(j.raterId) && (j.commentStudent || j.commentOpponent || j.comment) && (
                        <div className="ml-11 space-y-2">
                          {j.commentStudent && (
                            <div className="p-3 bg-secondary/10 rounded-lg text-sm">
                              <div className="font-medium text-xs text-muted-foreground mb-1">{studentName}:</div>
                              <div className="text-foreground">{j.commentStudent}</div>
                            </div>
                          )}
                          {j.commentOpponent && (
                            <div className="p-3 bg-muted/50 rounded-lg text-sm">
                              <div className="font-medium text-xs text-muted-foreground mb-1">{j.opponent}:</div>
                              <div className="text-muted-foreground">{j.commentOpponent}</div>
                            </div>
                          )}
                          {j.comment && !j.commentStudent && !j.commentOpponent && (
                            <div className="p-3 bg-muted/50 rounded-lg text-sm text-muted-foreground">
                              {j.comment}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
