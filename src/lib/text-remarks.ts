// Opmerkingen die een docent in Leerlingfeedback bij een tekst typt. Ze staan op de tekst en niet op een oordeel, dus ze tellen nergens als keuze.
import { db, type TextRemark } from "./db";

/** Uit een bestand, dus invoer van buiten: alleen wat klopt */
export const readRemarks = (value: unknown): TextRemark[] => !Array.isArray(value) ? [] : value.flatMap((r: Partial<TextRemark> | null) =>
  r && typeof r.id === "string" && typeof r.raterId === "string" && typeof r.text === "string" && Number.isSafeInteger(r.at)
    ? [{ id: r.id, raterId: r.raterId, raterName: typeof r.raterName === "string" ? r.raterName : undefined, text: r.text, at: r.at!, ...(r.covered === true && { covered: true }) }] : []);

/** Van dezelfde opmerking telt de nieuwste versie. Een gewiste blijft leeg staan, zodat een oude back-up haar niet terugbrengt. */
export function mergeRemarks(own: TextRemark[] = [], other: TextRemark[] = []): TextRemark[] {
  const merged = new Map(own.map((r) => [r.id, r]));
  for (const r of other) {
    const known = merged.get(r.id);
    if (!known || known.at < r.at || (known.at === r.at && known.covered && !r.covered)) merged.set(r.id, r);
  }
  return [...merged.values()];
}

export const saveRemark = (textId: number, remark: TextRemark) => db.transaction("rw", db.texts, async () => {
  const text = await db.texts.get(textId);
  if (text) await db.texts.update(textId, { remarks: mergeRemarks(text.remarks, [remark]) });
});
