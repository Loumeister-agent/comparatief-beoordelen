// Delen met een collega: wie een bestand zonder oordelen opent, stuurt later zijn oordelen terug.
import { markBackedUp } from "@/lib/backup";
import { db } from "@/lib/db";
import { type DatasetExport, importDataset } from "@/lib/exportImport";
import { keepGrades } from "@/lib/keep-grades";
import { perTextOf } from "@/lib/per-text";
import { senderKey } from "@/lib/rater-id";

const key = (assignmentId: number) => `terugsturen-${assignmentId}`;

const markReceived = (assignmentId: number) => localStorage.setItem(key(assignmentId), "ja");
export const isReceived = (assignmentId: number) => localStorage.getItem(key(assignmentId)) !== null;

const countTexts = (assignmentId: number) => db.texts.where("assignmentId").equals(assignmentId).count();

/**
 * Voert een import uit. Komen er teksten bij in een ontvangen opdracht, dan vervalt "Stuur terug":
 * die knop zou anders ook leerlingteksten van iemand anders meesturen. Deelt dezelfde collega opnieuw, dan zet openDataset haar terug.
 */
export async function withReceivedCheck<T>(runImport: () => Promise<T>): Promise<T> {
  const before = new Map<number, number>();
  for (const id of await db.assignments.toCollection().primaryKeys()) {
    await keepGrades(id); // een bestand kan teksten toevoegen en zo het gemiddelde verlagen
    if (isReceived(id)) before.set(id, await countTexts(id));
  }
  try {
    return await runImport();
  } finally {
    // Ook na een mislukte import: die kan al teksten hebben toegevoegd
    for (const [id, count] of before) {
      if (await countTexts(id) > count) localStorage.removeItem(key(id));
    }
  }
}

/** Opent een JSON-bestand; compareId is gevuld als het een ontvangen opdracht is om te vergelijken. */
export async function openDataset(file: File, into?: number) {
  const { assignment, assignmentMeta, judgements, sharedBy, texts: sent } = JSON.parse(await file.text()) as Partial<DatasetExport>;
  const before = new Map((await db.assignments.toArray()).map((a) => [a.id!, { key: a.linkKey, names: a.names, received: isReceived(a.id!) }]));
  const result = await withReceivedCheck(() => importDataset(file, into));
  // Een teruggezette back-up is zelf al het bestand
  if (result.isNew && assignmentMeta) await markBackedUp(result.assignmentId);
  const texts = await countTexts(result.assignmentId);
  // Opnieuw gedeeld door dezelfde collega, met een leerling erbij: "Stuur terug" blijft. Dezelfde collega is dezelfde sleutel,
  // of een bestand met al je teksten erin. Dat laatste haalt de knop ook terug als een eerdere versie van de app haar weghaalde.
  const old = before.get(result.assignmentId);
  const again = !!old && ((old.received && !!old.key && old.key === assignment?.linkKey) ||
    ((old.received || localStorage.getItem(senderKey(result.assignmentId)) !== null) && texts === sent?.length));
  if (judgements?.length !== 0 || !(result.isNew || again || isReceived(result.assignmentId))) return { result };
  markReceived(result.assignmentId);
  // Wie de opdracht deelt, bepaalt het aantal: zonder dit blijft een collega bij opnieuw delen op het oude aantal steken
  if (perTextOf(assignment, texts) !== perTextOf(await db.assignments.get(result.assignmentId), texts)) {
    await db.assignments.update(result.assignmentId, { comparisonsPerText: perTextOf(assignment, texts) });
  }
  if (assignment?.linkKey) await db.assignments.update(result.assignmentId, { linkKey: assignment.linkKey });
  // De tekst van een nieuwe leerling kan nieuwe namen bevatten om af te dekken
  if (old && Array.isArray(assignment?.names)) await db.assignments.update(result.assignmentId, { names: [...new Set([...old.names ?? [], ...assignment.names])] });
  if (assignment?.together) await db.assignments.update(result.assignmentId, { together: true });
  // Alleen zolang je nog niets koos: daarna zou een andere naam je eigen oordelen dubbel laten tellen
  if (sharedBy && await db.judgements.where("assignmentId").equals(result.assignmentId).count() === 0) {
    localStorage.setItem(senderKey(result.assignmentId), sharedBy);
  }
  return { result, compareId: result.assignmentId };
}

/** Bewaarde waarschuwing over twee docenten met dezelfde naam. */
export const clashKey = (assignmentId: number) => `dubbele-naam-${assignmentId}`;

export const SHARE_TOAST = {
  title: "Bestand voor je collega staat bij je downloads",
  description: "Stuur het per mail of Teams. Je collega opent de app en kiest 'Bestand openen'. Er staan geen oordelen in.",
  duration: 15000,
};

export const SEND_BACK_TOAST = {
  title: "Bestand met je oordelen staat bij je downloads",
  description: "Stuur het per mail of Teams terug naar je collega.",
  duration: 15000,
};
