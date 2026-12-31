// src/lib/reliability-status.ts
// Eén norm voor alle schermen: hoe vaak elke tekst is vergeleken, met een verbonden netwerk als voorwaarde.

import { COMPARISONS_MODERATE, COMPARISONS_TARGET } from "@/lib/constants";
import type { Judgement, Text } from "@/lib/db";
import { getOwnJudgements } from "@/lib/effective-judgements";
import { countUniqueRaters } from "@/lib/rater-analysis";
import { pairKey } from "@/lib/utils";

/**
 * De oordelen die als vergelijking tellen: per beoordelaar één per paar. Een eindoordeel vervangt in de
 * berekening de keuzes van de beoordelaars, maar maakt het aantal vergelijkingen niet kleiner.
 */
export function getCountedJudgements(all: Judgement[]): Judgement[] {
  const own = getOwnJudgements(all);
  const seen = new Set(own.map((j) => pairKey(j.textAId, j.textBId)));
  const finalOnly = new Map(
    all.filter((j) => j.isFinal).map((j) => [pairKey(j.textAId, j.textBId), j] as const).filter(([key]) => !seen.has(key)),
  );
  return [...own, ...finalOnly.values()];
}

/** Aantal vergelijkingen per tekst, in de volgorde van texts */
export function countPerText(texts: Text[], counted: Judgement[]): number[] {
  const counts = new Map<number, number>(texts.map((t) => [t.id!, 0]));
  for (const j of counted) {
    for (const id of [j.textAId, j.textBId]) if (counts.has(id)) counts.set(id, counts.get(id)! + 1);
  }
  return texts.map((t) => counts.get(t.id!)!);
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** Hoeveel vergelijkingen nog tot de norm; elke vergelijking telt voor twee teksten */
export function comparisonsLeft(counts: number[]): number {
  const short = counts.map((c) => Math.max(0, COMPARISONS_MODERATE - c));
  const total = counts.length * COMPARISONS_TARGET - sum(counts);
  return Math.max(0, Math.ceil(total / 2), ...short, Math.ceil(sum(short) / 2));
}

/** Wat er al is, welke paren deze beoordelaar nog kan doen en waar de teller naartoe loopt. Zo tellen start- en vergelijkscherm gelijk. */
export function getProgress(texts: Text[], all: Judgement[], raterId: string) {
  const counted = getCountedJudgements(all);
  const counts = countPerText(texts, counted);
  // Per beoordelaar telt alleen het nieuwste oordeel en een eindoordeel gaat voor: nog eens kiezen voegt niets toe
  const donePairs = new Set(
    all.filter((j) => j.raterId === raterId || j.isFinal).map((j) => pairKey(j.textAId, j.textBId)),
  );
  const open = texts
    .flatMap((textA, i) => texts.slice(i + 1).map((textB) => ({ textA, textB })))
    .filter((p) => !donePairs.has(pairKey(p.textA.id!, p.textB.id!)));
  // Meer dan de overgebleven paren kan niet
  const expected = counted.length + Math.min(comparisonsLeft(counts), open.length);
  return { counted, counts, donePairs, open, expected };
}

/** De norm is een gemiddelde, net als in het onderzoek. Geen tekst mag onder COMPARISONS_MODERATE blijven. */
export function getReliabilityStatus(counts: number[], graphConnected: boolean): "insufficient" | "moderate" | "reliable" {
  if (counts.length === 0 || !graphConnected) return "insufficient";
  if (comparisonsLeft(counts) === 0) return "reliable";
  return Math.min(...counts) >= COMPARISONS_MODERATE ? "moderate" : "insufficient";
}

/** Per tekst; haalt de hele groep de norm, dan is elke tekst vaak genoeg vergeleken. Staat ook in Excel en CSV. */
export function comparisonLabel(count: number, groupDone: boolean) {
  if (groupDone || count >= COMPARISONS_TARGET) return "Vaak genoeg vergeleken";
  if (count >= COMPARISONS_MODERATE) return "Nog enkele vergelijkingen nodig";
  return "Onvoldoende gegevens";
}

/** Wie al iets koos; nog niemand telt als één */
export const countRaters = (counted: Judgement[]) => Math.max(1, countUniqueRaters(counted.filter((j) => !j.isFinal)));

/** Kunnen deze beoordelaars de norm halen als ieder elk paar één keer beoordeelt? */
export const needsMoreRaters = (texts: number, raters: number) => raters * (texts - 1) < COMPARISONS_TARGET;

/** Richtlijn in gewone taal: totaal, aantal per persoon en of er collega's bij moeten */
export function comparisonAdvice(texts: number, raters: number): string {
  const total = (texts * COMPARISONS_TARGET) / 2;
  if (needsMoreRaters(texts, raters)) {
    const needed = Math.ceil(COMPARISONS_TARGET / (texts - 1));
    const each = Math.ceil(total / needed);
    return `Richtlijn: elke tekst ca. ${COMPARISONS_TARGET} keer vergelijken. Met ${texts} teksten zijn daar minstens ${needed} beoordelaars voor nodig, ieder ca. ${each} ${each === 1 ? "vergelijking" : "vergelijkingen"}.`;
  }
  return raters > 1
    ? `Richtlijn: samen ca. ${total} vergelijkingen, met ${raters} beoordelaars ca. ${Math.ceil(total / raters)} per persoon.`
    : `Richtlijn: ca. ${total} vergelijkingen. Met een collega erbij is dat ca. ${Math.ceil(total / 2)} per persoon.`;
}
