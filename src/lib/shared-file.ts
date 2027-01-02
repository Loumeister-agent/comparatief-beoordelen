// Delen met een collega: wie een bestand zonder oordelen opent, stuurt later zijn oordelen terug.
import { markBackedUp } from "@/lib/backup";
import { db } from "@/lib/db";
import { type DatasetExport, importDataset } from "@/lib/exportImport";
import { keepGrades } from "@/lib/keep-grades";
import { perTextOf } from "@/lib/per-text";
import { senderKey } from "@/lib/rater-id";
import { getReceived, isReceived, keepReceived, sameSender, setReceived, uploadTimes } from "@/lib/received";

export { isReceived };

const countTexts = (assignmentId: number) => db.texts.where("assignmentId").equals(assignmentId).count();

/** Voert een import uit. Wat er in een ontvangen opdracht bij komt, geldt niet als ontvangen: "Stuur terug" laat het weg. */
export async function beforeImport<T>(runImport: () => Promise<T>): Promise<T> {
  for (const id of await db.assignments.toCollection().primaryKeys()) {
    await keepGrades(id); // een bestand kan teksten toevoegen en zo het gemiddelde verlagen
    await keepReceived(id);
  }
  return runImport();
}

/** Opent een JSON-bestand; compareId is gevuld als het een ontvangen opdracht is om te vergelijken. */
export async function openDataset(file: File, into?: number, mayMerge?: (assignmentId: number) => boolean) {
  const { assignment, assignmentMeta, texts: fileTexts, judgements, sharedBy, sharedFrom } = JSON.parse(await file.text()) as Partial<DatasetExport>;
  const result = await beforeImport(() => importDataset(file, into, mayMerge));
  const id = result.assignmentId;
  // Een teruggezette back-up of een nieuw deelbestand is zelf al het bestand
  if (result.isNew && (assignmentMeta || judgements?.length === 0)) await markBackedUp(id);
  // Een eerdere versie van de app haalde "Stuur terug" weg bij opnieuw delen; de naam van de afzender staat er dan nog
  const lostFrom = localStorage.getItem(senderKey(id));
  const old = await getReceived(id) ?? (lostFrom !== null && lostFrom === sharedBy ? { times: [], name: lostFrom } : undefined);
  // Een deelbestand bevat nooit keuzes, ook niet tussen oud en nieuw
  if (judgements?.length !== 0 || fileTexts?.some((t) => t.revision?.choices?.length) || (!result.isNew && !old)) return { result };
  const sender = { from: sharedFrom, name: sharedBy };
  const again = !!old && sameSender({ from: old.from, name: old.name ?? (old.from ? undefined : lostFrom ?? undefined) }, sender);
  if (!old || again) {
    const fromFile = (await db.texts.bulkGet(result.textIds)).filter((t) => t !== undefined);
    setReceived(id, { times: [...new Set([...old?.times ?? [], ...uploadTimes(fromFile)])], from: sharedFrom ?? old?.from, name: sharedBy ?? old?.name });
    if (assignment?.linkKey) await db.assignments.update(id, { linkKey: assignment.linkKey });
  }
  // Wie de opdracht deelt, bepaalt het aantal: zonder dit blijft een collega bij opnieuw delen op het oude aantal steken
  const texts = await countTexts(id);
  const own = await db.assignments.get(id);
  if (perTextOf(assignment, texts) !== perTextOf(own, texts)) {
    await db.assignments.update(id, { comparisonsPerText: perTextOf(assignment, texts) });
  }
  // De tekst van een nieuwe leerling kan nieuwe namen bevatten om af te dekken
  if (!result.isNew && Array.isArray(assignment?.names)) await db.assignments.update(id, { names: [...new Set([...own?.names ?? [], ...assignment.names])] });
  if (assignment?.together) await db.assignments.update(id, { together: true });
  // Alleen zolang je nog niets koos: daarna zou een andere naam je eigen oordelen dubbel laten tellen
  if ((!old || again) && sharedBy && await db.judgements.where("assignmentId").equals(id).count() === 0) {
    localStorage.setItem(senderKey(id), sharedBy);
  }
  return { result, compareId: id };
}

/** Bewaarde waarschuwing over twee docenten met dezelfde naam. */
export const clashKey = (assignmentId: number) => `dubbele-naam-${assignmentId}`;

export const APP_URL = "https://loumeister.github.io/comparatief-beoordelen/";

/**
 * Bericht bij het deelbestand: aan het bestand zelf ziet een collega niet waar het opengaat.
 * Een kopie op een ander adres is vaak niet voor de collega te bereiken. Die werkt dan op APP_URL, en een link terug
 * wijst daarheen en vindt de teksten niet; een bestand kan wel terug.
 */
export const messageFor = (title: string, origin = window.location.origin) => `Wil je meebeoordelen? Het gaat om "${title}". Je ziet steeds twee teksten en kiest de betere. Je hebt geen account nodig.

1. Bewaar het bestand bij dit bericht op je telefoon of computer.
2. Ga naar ${APP_URL}
3. Kies "Bestand openen" en kies het bestand.
4. Ben je klaar? Kies "Stuur terug"${origin === new URL(APP_URL).origin ? " en stuur mij de link of het bestand." : ', dan "Maak bestand", en stuur mij dat bestand.'}`;

export const SEND_BACK_TOAST = {
  title: "Bestand met je oordelen staat bij je downloads",
  description: "Stuur het per mail of Teams terug naar je collega.",
  duration: 15000,
};
