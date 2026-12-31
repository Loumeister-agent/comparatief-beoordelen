// Cijfers die een docent al had, blijven staan: ook als het gemiddelde zakt door een leerling erbij of eraf.
import { db } from "@/lib/db";
import { groupsOnly, hasNoChoice } from "@/lib/per-text";
import { countPerText, getCountedJudgements } from "@/lib/reliability-status";

/** Roep aan zodra cijfers te zien zijn, en vóór een wijziging die het gemiddelde kan verlagen */
export async function keepGrades(assignmentId: number) {
  const assignment = await db.assignments.get(assignmentId);
  if (!assignment || hasNoChoice(assignment) || assignment.gradesShown) return;
  const texts = await db.texts.where("assignmentId").equals(assignmentId).toArray();
  const judgements = await db.judgements.where("assignmentId").equals(assignmentId).toArray();
  if (!groupsOnly(assignment, countPerText(texts, getCountedJudgements(judgements)))) {
    await db.assignments.update(assignmentId, { gradesShown: true });
  }
}
