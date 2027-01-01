// Welke teksten vaak genoeg zijn vergeleken voor een cijfer of groep. De andere, meestal later toegevoegd, blijven buiten
// de uitslag en buiten de cijfers van de rest.
import type { Judgement, Text } from "@/lib/db";
import { countPerText } from "@/lib/reliability-status";

const ENOUGH = 3;

/**
 * Meedoen kan met half zo veel vergelijkingen als een gewone tekst, en nooit meer dan 3. Zo verliest een tussenstand of
 * kleine groep, waarin iedereen nog weinig is vergeleken, geen cijfers. Gewoon is de middelste van de teksten die er bij de
 * eerste keuze al waren, en nooit meer dan het gekozen aantal: anders stijgt de eis door vergelijkingen met nieuwe teksten.
 * left: voor elke tekst die nog niet meedoet, hoeveel vergelijkingen er nog bij moeten; het kunnen er minder worden als
 * andere nieuwe teksten intussen ook gaan meedoen.
 */
export function enoughForGrade(texts: Text[], counted: Judgement[], perText: number): { placed: Text[]; left: Map<number, number> } {
  const start = Math.min(...counted.map((j) => new Date(j.createdAt).getTime()));
  const atStart = texts.filter((t) => new Date(t.createdAt).getTime() <= start);
  const first = atStart.length >= 2 ? atStart : texts;
  const counts = countPerText(first, counted).filter((c) => c > 0).sort((a, b) => a - b);
  const usual = Math.min(counts[Math.floor((counts.length - 1) / 2)] ?? 0, perText);
  const needed = Math.max(1, Math.min(ENOUGH, texts.length - 1, Math.floor(usual / 2)));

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
  const supported = (group: Set<Text>) => [...group].filter((t) => within(t, group) >= needed);

  // Begin bij de eerste teksten en laat de rest er een voor een bij: nieuwe teksten zeggen samen niets over hun plek in de
  // klas. Met twee extra is één vergelijking met wie meedoet genoeg; anders komt een grote groep nieuwe teksten er nooit bij, want die wordt
  // vooral onderling vergeleken.
  const all = new Set(texts);
  const core = settle(new Set(first), supported);
  // Een begin met twee of drie teksten haalt de eis onderling nooit; dan is de hele opdracht de klas
  const grown = settle(core.size ? core : settle(all, supported), (group) =>
    texts.filter((t) => group.has(t) || within(t, group) >= needed || (within(t, group) > 0 && within(t, all) >= needed + 2)));
  const placed = settle(grown, supported);
  return {
    placed: texts.filter((t) => placed.has(t)),
    left: new Map(texts.filter((t) => !placed.has(t)).map((t) => [t.id!, Math.max(1, needed - within(t, placed))])),
  };
}

/** Staat in plaats van een cijfer of groep, ook in de downloads */
export const neededLabel = (left: number, what: "cijfer" | "groep") =>
  `Nog ${left} ${left === 1 ? "vergelijking" : "vergelijkingen"} nodig voor een ${what}`;
