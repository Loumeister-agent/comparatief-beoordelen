// Voorbeeldmap: teksten om later weer in de klas te laten zien. Elk voorbeeld is een kopie met afgedekte namen,
// zonder bestandsnaam, cijfer of verwijzing naar de leerling, en blijft dus staan als de opdracht weg is.
import { db, type Example } from "./db";
import { keepWork } from "./keep-storage";
import { fromDataUrl, toDataUrl } from "./photos";

export const WHY_MAX = 200;
const FORMAT = "voorbeeldmap";

type FileExample = Omit<Example, "pages" | "createdAt"> & { pages?: string[]; createdAt: string };

export async function addExample(example: Omit<Example, "key" | "createdAt">) {
  await db.examples.add({ ...example, why: example.why.trim().slice(0, WHY_MAX), key: crypto.randomUUID(), createdAt: new Date() });
  // Zonder dit mag de browser bij ruimtegebrek alles weggooien. Een vraag, geen garantie; het bestand blijft de back-up.
  void keepWork();
}

/** Nieuwste eerst */
export const getExamples = async () => (await db.examples.toArray()).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

export async function examplesFile(): Promise<Blob> {
  const examples: FileExample[] = await Promise.all((await getExamples()).map(async ({ pages, createdAt, ...rest }) => ({
    ...rest, createdAt: createdAt.toISOString(), ...(pages && { pages: await Promise.all(pages.map(toDataUrl)) }),
  })));
  return new Blob([JSON.stringify({ format: FORMAT, version: 1, examples }, null, 2)], { type: "application/json" });
}

const text = (value: unknown) => typeof value === "string" ? value : "";

/** Invoer van buiten: alleen bekende velden van het goede type. null als er geen leesbare tekst in zit. */
function readExample(value: unknown): Example | null {
  const raw = (value ?? {}) as Record<string, unknown>;
  const key = text(raw.key);
  const content = text(raw.content);
  const contentHtml = text(raw.contentHtml) || undefined; // opgeschoond bij het tonen (TextBody)
  const sheets = Array.isArray(raw.pages) ? raw.pages : [];
  const pages = sheets.map(fromDataUrl).filter((p) => p !== null);
  if (!/^[\w-]{1,64}$/.test(key) || pages.length < sheets.length || !(content.trim() || contentHtml || pages.length)) return null;
  const date = new Date(text(raw.createdAt));
  return {
    key, content, contentHtml, ...(pages.length && { pages }),
    why: text(raw.why).trim().slice(0, WHY_MAX),
    consent: raw.consent === true || undefined,
    createdAt: Number.isNaN(date.getTime()) ? new Date() : date,
  };
}

/** null: dit is geen voorbeeldmap. Anders hoeveel voorbeelden erbij kwamen, er al stonden of niet te lezen waren. */
export async function openExamplesFile(json: string): Promise<{ added: number; known: number; unreadable: number } | null> {
  const data = JSON.parse(json) as { format?: unknown; version?: unknown; examples?: unknown } | null;
  if (data?.format !== FORMAT) return null;
  if (data.version !== 1 || !Array.isArray(data.examples)) throw new Error("Deze voorbeeldmap is gemaakt met een nieuwere versie van de app. Ververs de pagina en probeer het opnieuw.");
  const all: unknown[] = data.examples;
  const readable = all.map(readExample).filter((e) => e !== null);
  const unique = [...new Map(readable.map((e) => [e.key, e])).values()];
  return db.transaction("rw", db.examples, async () => {
    const known = new Set(await db.examples.toCollection().primaryKeys());
    const fresh = unique.filter((e) => !known.has(e.key));
    await db.examples.bulkAdd(fresh);
    return { added: fresh.length, known: unique.length - fresh.length, unreadable: all.length - readable.length };
  });
}

export function examplesOpenedToast({ added, known, unreadable }: { added: number; known: number; unreadable: number }) {
  const count = (n: number) => `${n} ${n === 1 ? "voorbeeld" : "voorbeelden"}`;
  return {
    title: "Voorbeeldmap geopend",
    description: [
      added ? `${count(added)} toegevoegd.` : "",
      known ? `${count(known)} ${known === 1 ? "stond" : "stonden"} er al.` : "",
      unreadable ? `${count(unreadable)} ${unreadable === 1 ? "was" : "waren"} niet te lezen.` : "",
    ].filter(Boolean).join(" ") || "Er stonden geen voorbeelden in.",
  };
}
