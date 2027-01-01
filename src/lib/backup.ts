// Welke keuzes en losse opmerkingen nog in geen enkel bestand staan. Per opdracht onthoudt de browser het laatste oordeel uit een back-up;
// op id en niet op tijd, want oordelen van een collega komen later binnen dan ze zijn gegeven.
import { db } from "@/lib/db";
import { exportDataset } from "@/lib/exportImport";

const key = (assignmentId: number) => `back-up-${assignmentId}`;

const remarksKey = (assignmentId: number) => `back-up-opmerkingen-${assignmentId}`;

const BETWEEN = "klassen ";

/** Losse opmerkingen, nieuwe versies met hun keuzes en keuzes tussen twee klassen hebben geen oplopend nummer: onthoud elke versie die in een bestand staat */
const remarksOf = async (assignmentId: number) =>
  [...(await db.texts.where("assignmentId").equals(assignmentId).toArray()).flatMap((t) => [
    ...(t.remarks ?? []).map((r) => `${r.id}|${r.at}`),
    ...(t.revision ? [`nieuw ${t.id}|${t.revision.at}`, ...t.revision.choices.map((c) => `nieuw ${t.id}|${c.raterId}|${c.at}`)] : []),
  ]), ...((await db.assignmentMeta.get(assignmentId))?.between ?? []).map((c) => `${BETWEEN}${c.a}-${c.b}|${c.raterId}|${c.at}`)];

const idsOf = async (assignmentId: number) =>
  (await db.judgements.where("assignmentId").equals(assignmentId).primaryKeys()) as number[];

/** Deze oordelen en losse opmerkingen staan in een bestand; standaard alles wat er nu is */
export async function markBackedUp(assignmentId: number, ids?: number[], remarks?: string[]) {
  const saved = remarks ?? await remarksOf(assignmentId);
  if (saved.length) localStorage.setItem(remarksKey(assignmentId), JSON.stringify(saved));
  localStorage.setItem(key(assignmentId), String(Math.max(0, ...ids ?? await idsOf(assignmentId))));
}

export async function countNotBackedUp(assignmentId: number): Promise<number> {
  const last = Number(localStorage.getItem(key(assignmentId)) ?? 0);
  const remarks: string[] = JSON.parse(localStorage.getItem(remarksKey(assignmentId)) ?? "[]");
  return (await idsOf(assignmentId)).filter((id) => id > last).length + (await remarksOf(assignmentId)).filter((r) => !remarks.includes(r)).length;
}

export const BACKUP_TOAST = {
  title: "Back-up staat bij je downloads",
  description: "Bewaar het bestand op een plek die je terugvindt. Met 'Bestand openen' op het startscherm zet je alles terug.",
};

/** Maakt het bestand. "Stuur terug" (settings: false) is ook een back-up, tenzij er teksten van anderen uit wegbleven */
export async function saveToFile(assignmentId: number, options?: { settings: boolean }) {
  const ids = await idsOf(assignmentId); // vooraf: een keuze uit een ander tabblad kan het bestand net missen
  const known: string[] = JSON.parse(localStorage.getItem(remarksKey(assignmentId)) ?? "[]");
  // Keuzes tussen twee klassen staan bij de instellingen, en die gaan niet mee met "Stuur terug"
  const remarks = (await remarksOf(assignmentId)).filter((r) => options?.settings !== false || !r.startsWith(BETWEEN) || known.includes(r));
  if (await exportDataset(assignmentId, options)) await markBackedUp(assignmentId, ids, remarks);
}
