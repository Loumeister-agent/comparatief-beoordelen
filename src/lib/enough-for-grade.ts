// Welke teksten vaak genoeg zijn vergeleken voor een cijfer of groep. De andere, meestal later toegevoegd, blijven buiten
// de uitslag en buiten de cijfers van de rest.
import type { Judgement, Text } from "@/lib/db";
import { leastPerText } from "@/lib/per-text";

const ENOUGH = 3;

/**
 * Een later toegevoegde tekst doet mee na 3 vergelijkingen met teksten die meedoen, of minder als de docent een laag aantal
 * per tekst koos. Dat ligt vast, zodat "nog 2" ook hoogstens 2 blijft. Voor de teksten die er bij de eerste keuze al waren
 * is half zo veel als de middelste van hen genoeg: zo verliest een tussenstand, waarin iedereen nog weinig is vergeleken,
 * geen cijfers.
 * left: voor elke tekst die nog niet meedoet, hoeveel vergelijkingen met teksten die meedoen er hoogstens nog bij moeten.
 */
export function enoughForGrade(texts: Text[], counted: Judgement[], perText: number): { placed: Text[]; left: Map<number, number> } {
  const start = Math.min(...counted.map((j) => new Date(j.createdAt).getTime()));
  const atStart = texts.filter((t) => new Date(t.createdAt).getTime() <= start);
  const first = new Set(atStart.length >= 2 ? atStart : texts);

  /** Hoe vaak een tekst is vergeleken met teksten uit deze groep */
  const within = (t: Text, group: Set<Text>) => {
    const ids = new Set([...group].map((g) => g.id!));
    return counted.filter((j) => (j.textAId === t.id && ids.has(j.textBId)) || (j.textBId === t.id && ids.has(j.textAId))).length;
  };
  /** Herhaalt tot er niets meer verandert, want wie meedoet hangt af van wie er nog meer meedoen */
  const settle = (group: Set<Text>, next: (group: Set<Text>) => Text[]): Set<Text> => {
    const after = new Set(next(group));
    return after.size === group.size ? group : settle(after, next);
  };

  const needed = Math.max(1, Math.min(ENOUGH, texts.length - 1, Math.floor(perText / 2)));
  const counts = [...first].map((t) => within(t, first)).filter((c) => c > 0).sort((a, b) => a - b);
  const usual = counts[Math.floor((counts.length - 1) / 2)] ?? 0;
  const neededFor = (t: Text) => first.has(t) ? Math.max(1, Math.min(needed, Math.floor(usual / 2))) : needed;
  const supported = (group: Set<Text>) => [...group].filter((t) => within(t, group) >= neededFor(t));

  // Begin bij de eerste teksten en laat de rest er een voor een bij: nieuwe teksten zeggen samen niets over hun plek in de
  // klas. Met een vergelijking extra is een met wie meedoet genoeg, want een groep nieuwe teksten wordt vooral onderling
  // vergeleken. Nooit meer dan leastPerText: aan het eind van de ronde heeft dus iedereen een plek.
  const all = new Set(texts);
  const anyway = Math.min(ENOUGH + 1, leastPerText(perText));
  const core = settle(first, supported);
  const grown = settle(core.size ? core : settle(all, supported), (group) =>
    texts.filter((t) => group.has(t) || within(t, group) >= neededFor(t) || (within(t, group) > 0 && within(t, all) >= anyway)));
  const placed = settle(grown, supported);
  return {
    placed: texts.filter((t) => placed.has(t)),
    left: new Map(texts.filter((t) => !placed.has(t)).map((t) => [t.id!, Math.max(1, needed - within(t, placed))])),
  };
}

/** Staat in plaats van een cijfer of groep, ook in de downloads */
export const neededLabel = (left: number, what: "cijfer" | "groep") =>
  `Nog ${left} ${left === 1 ? "vergelijking" : "vergelijkingen"} nodig voor een ${what}`;
