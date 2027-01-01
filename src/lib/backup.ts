// Welke keuzes nog in geen enkel bestand staan. Per opdracht onthoudt de browser het laatste oordeel uit een back-up;
// op id en niet op tijd, want oordelen van een collega komen later binnen dan ze zijn gegeven.
import { db } from "@/lib/db";
import { exportDataset } from "@/lib/exportImport";

const key = (assignmentId: number) => `back-up-${assignmentId}`;

const idsOf = async (assignmentId: number) =>
  (await db.judgements.where("assignmentId").equals(assignmentId).primaryKeys()) as number[];

/** Deze oordelen staan in een bestand; standaard alles wat er nu is */
export async function markBackedUp(assignmentId: number, ids?: number[]) {
  localStorage.setItem(key(assignmentId), String(Math.max(0, ...ids ?? await idsOf(assignmentId))));
}

export async function countNotBackedUp(assignmentId: number): Promise<number> {
  const last = Number(localStorage.getItem(key(assignmentId)) ?? 0);
  return (await idsOf(assignmentId)).filter((id) => id > last).length;
}

export const BACKUP_TOAST = {
  title: "Back-up staat bij je downloads",
  description: "Bewaar het bestand op een plek die je terugvindt. Met 'Bestand openen' op het startscherm zet je alles terug.",
};

/** Maakt het bestand. "Stuur terug" (settings: false) is ook een back-up, tenzij er teksten van anderen uit wegbleven */
export async function saveToFile(assignmentId: number, options?: { settings: boolean }) {
  const ids = await idsOf(assignmentId); // vooraf: een keuze uit een ander tabblad kan het bestand net missen
  if (await exportDataset(assignmentId, options)) await markBackedUp(assignmentId, ids);
}
