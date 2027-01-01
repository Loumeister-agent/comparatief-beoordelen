// Oud en nieuw: de herschreven versie staat op de tekst zelf. Zo telt ze nergens mee in de rangorde, en blijft ze bij de goede leerling
// bij verwijderen, back-up en delen.
import { db, type Revision, type RevisionChoice, type Text } from "./db";
import { displayOrder } from "./display-order";
import { knownNames } from "./known-names";
import { fromDataUrl, toDataUrl } from "./photos";
import { nameKey, overlap, shingles, toWords } from "./preflight";

export type RevisionFile = Omit<Revision, "pages"> & { pages?: string[] };

export const choiceOf = (text: Text, raterId: string) => text.revision?.choices.find((c) => c.raterId === raterId)?.better;

/** Beide versies als blad, links en rechts willekeurig maar vast per tekst en beoordelaar. Niets op het scherm zegt welke de nieuwe is. */
export function blindPair(text: Text, raterId: string) {
  const { content, contentHtml, pages } = text.revision!;
  // Opmaak bij maar één versie zou verraden welke het is
  const styled = !!text.contentHtml && !!contentHtml;
  // Een geplakte foto staat alleen in de opmaak; zonder zou het blad leeg zijn
  const html = (h?: string) => styled || h?.includes("<img") ? h : undefined;
  const old = { ...text, contentHtml: html(text.contentHtml) };
  const fresh = { ...text, id: -text.id!, content, contentHtml: html(contentHtml), pages };
  const { left, right, leftIsA: leftIsOld } = displayOrder(old, fresh, raterId);
  // Zonder id: draaien en bewaren hoort bij de gewone tekst
  const sheet = (t: Text, name: string) => ({ ...t, id: undefined, anonymizedName: name });
  return { left: sheet(left, "Versie A"), right: sheet(right, "Versie B"), leftIsOld };
}

export const revisionForFile = async ({ pages, ...revision }: Revision, withChoices: boolean): Promise<RevisionFile> =>
  ({ ...revision, choices: withChoices ? revision.choices : [], ...(pages && { pages: await Promise.all(pages.map(toDataUrl)) }) });

/** Uit een bestand, dus invoer van buiten: alleen wat klopt. undefined als er geen versie is om te lezen */
export function readRevision(value: unknown): Revision | undefined {
  const r = value as Partial<RevisionFile> | null | undefined;
  if (!r || typeof r.content !== "string" || !Number.isSafeInteger(r.at)) return undefined;
  const pages = Array.isArray(r.pages) ? r.pages.map(fromDataUrl).filter((p) => p !== null) : [];
  const contentHtml = typeof r.contentHtml === "string" ? r.contentHtml : undefined;
  if (!r.content && !contentHtml && !pages.length) return undefined;
  const choices = (Array.isArray(r.choices) ? r.choices : []).flatMap((c: Partial<RevisionChoice> | null): RevisionChoice[] =>
    c && typeof c.raterId === "string" && ["old", "new", "equal"].includes(c.better!) && Number.isSafeInteger(c.at)
      ? [{ raterId: c.raterId, raterName: typeof c.raterName === "string" ? c.raterName : undefined, better: c.better!, at: c.at! }] : []);
  return { content: r.content, contentHtml, ...(pages.length && { pages }), at: r.at!, choices };
}

/** Per beoordelaar telt de nieuwste keuze */
export const addChoices = (own: RevisionChoice[], other: RevisionChoice[]) => {
  const merged = new Map(own.map((c) => [c.raterId, c]));
  for (const c of other) if (!merged.has(c.raterId) || merged.get(c.raterId)!.at < c.at) merged.set(c.raterId, c);
  return [...merged.values()];
};

/** Wat er na het openen van een bestand staat: de versie die het laatst is toegevoegd. 'older': het bestand heeft een eerdere versie, die vervalt */
export function mergeRevision(own: Revision | undefined, file: Revision | undefined): Revision | "same" | "older" {
  if (!file) return "same";
  if (!own) return file;
  // Twee docenten kunnen dezelfde tekst elk zelf toevoegen: dan tellen de keuzes van allebei
  if (own.content !== file.content || (!own.content.trim() && own.at !== file.at)) return file.at > own.at ? file : "older";
  const choices = addChoices(own.choices, file.choices);
  const morePages = (file.pages?.length ?? 0) > (own.pages?.length ?? 0); // foto's die eerder ontbraken
  if (!morePages && JSON.stringify(choices) === JSON.stringify(own.choices)) return "same";
  return { ...own, ...(morePages && { pages: file.pages }), at: Math.max(own.at, file.at), choices };
}

export const saveRevisionChoice = (textId: number, choice: RevisionChoice) => db.transaction("rw", db.texts, async () => {
  const revision = (await db.texts.get(textId))?.revision;
  if (!revision) throw new Error("Nieuwe versie niet gevonden");
  await db.texts.update(textId, { revision: { ...revision, choices: addChoices(revision.choices, [choice]) } });
});

/** Namen die alleen in de bestandsnamen van de nieuwe versies staan. Die bestandsnamen worden niet bewaard, de namen moeten wel afgedekt. */
export function namesInNew(stored: Text[], added: { text: Text; content: string; originalFilename: string }[]): string[] {
  const before = knownNames(stored);
  // Samen met de eerste bestandsnamen blijkt wat een titel is en geen naam
  const both = knownNames(stored.map((t) => {
    const fresh = added.find((a) => a.text.id === t.id);
    return fresh ? { ...t, content: `${t.content}\n${fresh.content}`, originalFilename: `${t.originalFilename} ${fresh.originalFilename}` } : t;
  }));
  return [...knownNames(added.map((a) => ({ ...a, anonymizedName: "" })))].filter((n) => both.has(n) && !before.has(n));
}

/** Voorstel bij welke leerling een bestand hoort; de docent kijkt het na. Bij twijfel geen voorstel. */
export function suggestText(fileName: string, content: string, texts: Text[]): number | undefined {
  const words = shingles(toWords(content));
  const alike = texts.map((t) => ({ id: t.id, score: overlap(words, shingles(toWords(t.content))) })).sort((a, b) => b.score - a.score);
  // Wie herschrijft, laat zinnen staan. Teksten van twee leerlingen delen bijna nooit vijf woorden op rij.
  if (alike[0]?.score >= 0.1 && alike[0].score > 2 * (alike[1]?.score ?? 0)) return alike[0].id;

  const only = (found: Text[]) => found.length === 1 ? found[0].id : undefined;
  const same = only(texts.filter((t) => nameKey(t.originalFilename) === nameKey(fileName)));
  if (same) return same;
  const namesOf = (name: string) => new Set(nameKey(name).match(/\p{L}{3,}/gu) ?? []);
  const known = texts.map((t) => ({ t, names: namesOf(t.originalFilename) }));
  const unique = (name: string) => known.filter(({ names }) => names.has(name)).length === 1;
  const here = namesOf(fileName);
  return only(known.filter(({ names }) => [...names].some((n) => here.has(n) && unique(n))).map(({ t }) => t));
}
