import { db, type AssignmentMeta } from "@/lib/db";

/** Bewaart instellingen. Een geïmporteerde opdracht heeft nog geen rij; update() zou dan stil niets opslaan. */
export async function saveAssignmentMeta(assignmentId: number, changes: Partial<AssignmentMeta>) {
  await db.transaction("rw", db.assignmentMeta, async () => {
    const meta = await db.assignmentMeta.get(assignmentId);
    await db.assignmentMeta.put({ judgementMode: "accumulate", seRepeatThreshold: 1.0, ...meta, ...changes, assignmentId });
  });
}
