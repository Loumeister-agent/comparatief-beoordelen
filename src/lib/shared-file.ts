// Delen met een collega: wie een bestand zonder oordelen opent, stuurt later zijn oordelen terug.
import { db } from "@/lib/db";
import { type DatasetExport, importDataset } from "@/lib/exportImport";

const key = (assignmentId: number) => `terugsturen-${assignmentId}`;

const markReceived = (assignmentId: number) => localStorage.setItem(key(assignmentId), "ja");
export const isReceived = (assignmentId: number) => localStorage.getItem(key(assignmentId)) !== null;

const countTexts = (assignmentId: number) => db.texts.where("assignmentId").equals(assignmentId).count();

/**
 * Voert een import uit. Komen er teksten bij in een ontvangen opdracht, dan vervalt "Stuur terug":
 * die knop zou anders ook leerlingteksten van iemand anders meesturen.
 */
export async function withReceivedCheck<T>(runImport: () => Promise<T>): Promise<T> {
  const before = new Map<number, number>();
  for (const id of await db.assignments.toCollection().primaryKeys()) {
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
export async function openDataset(file: File) {
  // importDataset geeft geen id terug; zoek op dezelfde manier als de import zelf
  const { assignment, judgements } = JSON.parse(await file.text()) as Partial<DatasetExport>;
  const findAssignment = () => db.assignments.where("title").equals(assignment?.title ?? "")
    .filter(a => a.genre === assignment?.genre).first();
  const existing = await findAssignment();
  const result = await withReceivedCheck(() => importDataset(file));
  const imported = await findAssignment();
  if (judgements?.length !== 0 || !imported || (existing && !isReceived(existing.id!))) return { result };
  markReceived(imported.id!);
  return { result, compareId: imported.id };
}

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
