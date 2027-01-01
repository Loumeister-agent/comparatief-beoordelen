// Opmerkingen bij het vergelijken: van wie ze zijn, en welke je kunt hergebruiken.
import { remarkKey } from "./class-picture";
import type { Judgement } from "./db";
import { coverStudents } from "./known-names";

/** Opmerkingen per tekst; oude oordelen hebben er één voor het hele paar */
export const commentsOf = (j: Judgement): [number, string][] => {
  const shared = !j.commentA && !j.commentB ? j.comment : undefined;
  return [[j.textAId, j.commentA || shared || ""], [j.textBId, j.commentB || shared || ""]];
};

/**
 * Eigen eerdere opmerkingen om opnieuw te gebruiken, de vaakst gebruikte eerst. Niet wat je over een van de teksten
 * in beeld schreef, want dat kan de keuze sturen, en niets met een bekende naam.
 */
export function reusableRemarks(own: Judgement[], onScreen: (number | undefined)[], names: Set<string>, max = 4): string[] {
  const all = own.flatMap(commentsOf).map(([id, text]) => ({ id, text: text.trim() })).filter(c => c.text);
  const hidden = new Set(all.filter(c => onScreen.includes(c.id)).map(c => remarkKey(c.text)));
  const found = new Map<string, { text: string; texts: Set<number> }>();
  for (const { id, text } of all) {
    const key = remarkKey(text);
    if (hidden.has(key) || coverStudents(text, names) !== text) continue;
    const same = found.get(key);
    if (same) same.texts.add(id);
    else found.set(key, { text, texts: new Set([id]) });
  }
  return [...found.values()].sort((a, b) => b.texts.size - a.texts.size).slice(0, max).map(r => r.text);
}
