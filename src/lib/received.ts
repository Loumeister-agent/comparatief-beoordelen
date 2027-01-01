// Welke opdrachten je van een collega kreeg, van wie, en welke teksten. Alleen die teksten gaan met "Stuur terug" mee.
import { db } from "@/lib/db";

interface Received {
  texts: number[];
  from?: string; // kenmerk van de browser die deelde
  name?: string;
}

const key = (assignmentId: number) => `terugsturen-${assignmentId}`;

export const isReceived = (assignmentId: number) => localStorage.getItem(key(assignmentId)) !== null;
export const setReceived = (assignmentId: number, received: Received) => localStorage.setItem(key(assignmentId), JSON.stringify(received));

/** undefined: niet ontvangen. Eerder stond er alleen "ja": toen verviel de knop bij een vreemde tekst, dus alles is ontvangen. */
export async function getReceived(assignmentId: number): Promise<Received | undefined> {
  const stored = localStorage.getItem(key(assignmentId));
  if (stored === null) return undefined;
  if (stored !== "ja") return JSON.parse(stored);
  return { texts: await db.texts.where("assignmentId").equals(assignmentId).primaryKeys() as number[] };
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

/** Een naam kan later zijn ingevuld en een bestand kan van vóór het kenmerk zijn; alleen een echt verschil is een ander */
export const sameSender = (a: Omit<Received, "texts">, b: Omit<Received, "texts">) =>
  a.from && b.from ? a.from === b.from || (!!a.name && a.name === b.name) : !a.name || !b.name || a.name === b.name;
