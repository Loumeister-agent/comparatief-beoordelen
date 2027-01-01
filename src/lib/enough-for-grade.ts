// Welke teksten vaak genoeg zijn vergeleken voor een cijfer of groep. De andere, meestal later toegevoegd, blijven buiten
// de uitslag en buiten de cijfers van de rest.
import type { Judgement, Text } from "@/lib/db";
import { componentOf } from "@/lib/graph";
import { countPerText } from "@/lib/reliability-status";

const ENOUGH = 3;

/** Hoe vaak een gewone tekst is vergeleken: de middelste van de teksten die er bij de eerste keuze al waren */
function usualCount(texts: Text[], counted: Judgement[]): number {
  const start = Math.min(...counted.map((j) => new Date(j.createdAt).getTime()));
  const first = texts.filter((t) => new Date(t.createdAt).getTime() <= start);
  const counts = countPerText(first.length >= 2 ? first : texts, counted).filter((c) => c > 0).sort((a, b) => a - b);
  return counts[Math.floor((counts.length - 1) / 2)] ?? 0;
}

/**
 * Nodig is half zo veel als een gewone tekst, en nooit meer dan 3. Zo verliest een tussenstand of kleine groep, waarin
 * iedereen nog weinig is vergeleken, geen cijfers. Gewoon is nooit meer dan het gekozen aantal: anders stijgt de eis als de
 * eerste teksten extra worden vergeleken met nieuwe. En niet meer dan één beoordelaar kan halen.
 * left: voor elke tekst die nog niet meedoet, hoeveel vergelijkingen er nog bij moeten.
 */
export function enoughForGrade(texts: Text[], counted: Judgement[], perText: number): { placed: Text[]; left: Map<number, number> } {
  const usual = Math.min(usualCount(texts, counted), perText);
  const needed = Math.max(1, Math.min(ENOUGH, texts.length - 1, Math.floor(usual / 2)));

  // Alleen vergelijkingen met teksten die zelf meedoen tellen: twee nieuwe teksten zeggen niets over elkaars plek in de klas
  let placed = texts;
  for (;;) {
    const ids = new Set(placed.map((t) => t.id!));
    const inside = counted.filter((j) => ids.has(j.textAId) && ids.has(j.textBId));
    const counts = countPerText(placed, inside);
    const group = componentOf(placed, inside);
    const linked = (t: Text) => {
      // Losse groepjes van een begonnen ronde of van twee docenten blijven; een los groepje nieuwe teksten niet
      const members = counts.filter((_, i) => group.get(placed[i].id!) === group.get(t.id!));
      return needed === 1 || members.reduce((a, b) => a + b, 0) / members.length >= usual / 2;
    };
    const keep = placed.filter((t, i) => counts[i] >= needed && linked(t));
    if (keep.length === placed.length) break;
    placed = keep;
  }

  const ids = new Set(placed.map((t) => t.id!));
  const left = new Map(texts.filter((t) => !ids.has(t.id!)).map((t) => {
    const useful = counted.filter((j) => (j.textAId === t.id && ids.has(j.textBId)) || (j.textBId === t.id && ids.has(j.textAId)));
    return [t.id!, Math.max(1, needed - useful.length)];
  }));
  return { placed, left };
}

/** Staat in plaats van een cijfer of groep, ook in de downloads */
export const neededLabel = (left: number, what: "cijfer" | "groep") =>
  `Nog ${left} ${left === 1 ? "vergelijking" : "vergelijkingen"} nodig voor een ${what}`;
