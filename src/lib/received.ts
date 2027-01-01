// Welke opdrachten je van een collega kreeg, van wie, en welke teksten. Alleen die teksten gaan met "Stuur terug" mee.
import { db, type Text } from "@/lib/db";

interface Received {
  times: number[]; // uploadtijden: die blijven gelijk als je een tekst weghaalt en uit een back-up terugzet
  from?: string; // kenmerk van de browser die deelde
  name?: string;
}

const key = (assignmentId: number) => `terugsturen-${assignmentId}`;

export const isReceived = (assignmentId: number) => localStorage.getItem(key(assignmentId)) !== null;
export const setReceived = (assignmentId: number, received: Received) => localStorage.setItem(key(assignmentId), JSON.stringify(received));

export const forgetReceived = (assignmentId: number) => localStorage.removeItem(key(assignmentId));

export const uploadTimes = (texts: Pick<Text, "createdAt">[]) => texts.map((t) => new Date(t.createdAt).getTime());
const textsOf = (assignmentId: number) => db.texts.where("assignmentId").equals(assignmentId).toArray();

/** undefined: niet ontvangen. Eerder stond er alleen "ja": toen verviel de knop bij een vreemde tekst, dus alles is ontvangen. */
export async function getReceived(assignmentId: number): Promise<Received | undefined> {
  const stored = localStorage.getItem(key(assignmentId));
  if (stored === null) return undefined;
  return stored === "ja" ? { times: uploadTimes(await textsOf(assignmentId)) } : JSON.parse(stored);
}

/** Wat "Stuur terug" meestuurt, als bestand en als link, en welke teksten achterblijven */
export async function toSendBack(assignmentId: number) {
  const received = await getReceived(assignmentId);
  const all = await textsOf(assignmentId);
  const texts = all.filter((t) => !received || received.times.includes(t.createdAt.getTime()));
  const ids = new Set(texts.map((t) => t.id));
  const judgements = (await db.judgements.where("assignmentId").equals(assignmentId).toArray()).filter((j) => ids.has(j.textAId) && ids.has(j.textBId));
  return { texts, judgements, left: all.filter((t) => !ids.has(t.id)), name: received?.name };
}

/** Roep aan vóór er teksten bij komen, zodat die niet als ontvangen gelden */
export async function keepReceived(assignmentId: number) {
  const received = await getReceived(assignmentId);
  if (received) setReceived(assignmentId, received);
}

/** Kenmerk van deze browser in een deelbestand: zo herkent een collega dat dezelfde docent opnieuw deelt */
export function ownBrowserId() {
  const id = localStorage.getItem("deelt") ?? crypto.randomUUID();
  localStorage.setItem("deelt", id);
  return id;
}

/** Bij twijfel een ander: zo komt een leerlingtekst nooit bij een docent die hem niet had */
export const sameSender = (a: Omit<Received, "times">, b: Omit<Received, "times">) =>
  (!!a.from && a.from === b.from) || (!!a.name && a.name === b.name);
