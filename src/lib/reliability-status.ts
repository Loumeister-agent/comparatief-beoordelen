// src/lib/reliability-status.ts
// Eén telling voor alle schermen: hoe vaak elke tekst is vergeleken, met een verbonden netwerk als voorwaarde.
// perText is het gemiddelde dat de docent voor de opdracht koos (perTextOf).

import type { Judgement, Text } from "@/lib/db";
import { getOwnJudgements } from "@/lib/effective-judgements";
import { componentOf, isConnected } from "@/lib/graph";
import type { Pair } from "@/lib/pairing";
import { leastPerText, workload } from "@/lib/per-text";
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

/** Hoeveel er nog bij moet voor het gemiddelde */
const forAverage = (counts: number[], perText: number) => Math.max(0, Math.ceil((counts.length * perText - sum(counts)) / 2));

/** Hoeveel er nog bij moet voor de teksten die achterblijven. Elke beoordelaar kan die maar één keer tegen elkaar zetten. */
function forLagging(counts: number[], perText: number, least: number): number {
  const raters = Math.ceil(perText / Math.max(1, counts.length - 1));
  const short = counts.map((c) => least - c).filter((c) => c > 0);
  return Math.max(0, ...short, Math.ceil(sum(short) / 2), sum(short) - (raters * short.length * (short.length - 1)) / 2);
}

/** Hoeveel vergelijkingen nog tot de norm; elke vergelijking telt voor twee teksten */
export const comparisonsLeft = (counts: number[], perText: number, least = leastPerText(perText)): number =>
  Math.max(forAverage(counts, perText), forLagging(counts, perText, least));

/** Hoeveel paren nog vrij te kiezen zijn voordat alleen teksten die achterblijven aan de beurt zijn */
export const freeChoices = (counts: number[], perText: number, least: number): number =>
  forAverage(counts, perText) - forLagging(counts, perText, least);

/**
 * Welke open paren de uitslag nog beter maken, de nuttigste eerst. Niet verder dan de norm, behalve om losse groepjes te
 * verbinden. Leeg betekent: niets meer te doen, dus ook geen knop naar het vergelijkscherm.
 */
export function helpfulPairs(texts: Text[], counted: Judgement[], counts: number[], open: Pair[], perText: number, least = leastPerText(perText)): Pair[] {
  const group = componentOf(texts, counted);
  const connected = isConnected(texts, counted);
  const average = forAverage(counts, perText);
  const lagging = forLagging(counts, perText, least);
  if (connected && average + lagging === 0) return [];
  if (average > lagging) return open;
  // Alles wat nog moet, gaat op aan teksten die achterblijven (bijvoorbeeld later toegevoegd): andere paren zijn extra werk
  const behind = new Set(texts.filter((_, i) => counts[i] < least).map((t) => t.id!));
  const value = ({ textA, textB }: Pair) =>
    (group.get(textA.id!) !== group.get(textB.id!) ? 4 : 0) + Number(behind.has(textA.id!)) + Number(behind.has(textB.id!));
  const useful = open.filter((p) => value(p) > 0).sort((a, b) => value(b) - value(a));
  return useful.length > 0 || average === 0 ? useful : open;
}

/**
 * Wat er al is, welke paren deze beoordelaar nog kan doen en waar de teller naartoe loopt. Zo tellen start- en vergelijkscherm gelijk.
 * planned: met hoeveel mensen het werk wordt verdeeld (ratersPlanned). Zolang niet ieders keuzes er zijn, stopt deze
 * beoordelaar bij zijn deel (shareDone).
 */
export function getProgress(texts: Text[], all: Judgement[], raterId: string, perText: number, planned = 1) {
  const counted = getCountedJudgements(all);
  const counts = countPerText(texts, counted);
  // Per beoordelaar telt alleen het nieuwste oordeel en een eindoordeel gaat voor: nog eens kiezen voegt niets toe
  const donePairs = new Set(
    all.filter((j) => j.raterId === raterId || j.isFinal).map((j) => pairKey(j.textAId, j.textBId)),
  );
  const undone = texts
    .flatMap((textA, i) => texts.slice(i + 1).map((textB) => ({ textA, textB })))
    .filter((p) => !donePairs.has(pairKey(p.textA.id!, p.textB.id!)));
  const open = helpfulPairs(texts, counted, counts, undone, perText);
  const loose = new Set(componentOf(texts, counted).values()).size - 1;
  // Meer dan de overgebleven paren kan niet
  const left = Math.min(Math.max(comparisonsLeft(counts, perText), loose), open.length);
  const base = { counted, counts, donePairs, shareDone: false };

  const votes = counted.filter((j) => !j.isFinal);
  const raters = new Set([raterId, ...votes.map((j) => j.raterId ?? "unknown")]).size;
  if (raters >= planned || open.length === 0) {
    return { ...base, open, expected: counted.length + left, goal: { judgements: counted, counts, perText, least: leastPerText(perText) } };
  }
  // Ieder verdeelt het eigen deel ook over alle teksten, anders blijven bij het samenvoegen dezelfde teksten achter
  const own = votes.filter((j) => j.raterId === raterId);
  const share = Math.max(0, Math.ceil(workload(texts.length, perText).total / planned) - own.length);
  const goal = { judgements: own, counts: countPerText(texts, own), perText: perText / planned, least: Math.ceil(leastPerText(perText) / planned) };
  const forShare = helpfulPairs(texts, own, goal.counts, undone, goal.perText, goal.least);
  return {
    ...base, open: share > 0 && forShare.length > 0 ? forShare : open, goal,
    expected: counted.length + Math.min(left, share), shareDone: share === 0,
  };
}

/** Het gekozen aantal is een gemiddelde, net als in het onderzoek. Geen tekst mag onder leastPerText blijven. */
export function getReliabilityStatus(counts: number[], graphConnected: boolean, perText: number): "insufficient" | "moderate" | "reliable" {
  if (counts.length === 0 || !graphConnected) return "insufficient";
  if (comparisonsLeft(counts, perText) === 0) return "reliable";
  return Math.min(...counts) >= leastPerText(perText) ? "moderate" : "insufficient";
}

/** Per tekst; haalt de hele groep de norm, dan is elke tekst vaak genoeg vergeleken. Staat ook in Excel en CSV. */
export function comparisonLabel(count: number, groupDone: boolean, perText: number) {
  if (groupDone || count >= perText) return "Vaak genoeg vergeleken";
  if (count >= leastPerText(perText)) return "Nog enkele vergelijkingen nodig";
  return "Onvoldoende gegevens";
}

const ENOUGH_FOR_GRADE = 3;
/**
 * Zoveel vergelijkingen heeft een tekst nodig voor een cijfer of groep: half zo veel als een gewone tekst in deze
 * opdracht, en nooit meer dan 3. Zo valt een later toegevoegde leerling eerst buiten de uitslag, maar verliest een
 * tussenstand of kleine groep, waarin iedereen nog weinig is vergeleken, geen cijfers. Nooit meer dan leastPerText, want
 * daarna biedt de app geen paren meer aan, en niet meer dan één beoordelaar kan halen.
 * shortcut: meer nieuwe dan oude teksten tellen zelf als gewoon, en krijgen dus eerder een cijfer
 */
export function neededForGrade(counts: number[], perText: number): number {
  const judged = counts.filter((c) => c > 0).sort((a, b) => a - b);
  const usual = judged[Math.floor((judged.length - 1) / 2)] ?? 0;
  return Math.max(1, Math.min(ENOUGH_FOR_GRADE, leastPerText(perText), counts.length - 1, Math.floor(usual / 2)));
}

/** Staat in plaats van een cijfer of groep, ook in de downloads */
export const neededLabel = (count: number, needed: number) => {
  const left = Math.max(1, needed - count);
  return `Nog ${left} ${left === 1 ? "vergelijking" : "vergelijkingen"} nodig`;
};

/** Wie al iets koos; nog niemand telt als één */
export const countRaters = (counted: Judgement[]) => Math.max(1, countUniqueRaters(counted.filter((j) => !j.isFinal)));

/** Kunnen deze beoordelaars de norm halen als ieder elk paar één keer beoordeelt? */
export const needsMoreRaters = (texts: number, raters: number, perText: number) => raters * (texts - 1) < perText;

/** Wat nog helpt als deze beoordelaar geen paren meer heeft, en met welke knop op het startscherm */
export function whatHelps(texts: Text[], all: Judgement[], raterId: string, received: boolean, perText: number, together = false): { text: string; button?: string } {
  const raters = new Set(getOwnJudgements(all).map((j) => j.raterId ?? "unknown"));
  if (received && raters.has(raterId)) return { text: "Stuur je oordelen terug naar je collega.", button: "Stuur terug" };
  const others = [...raters].filter((id) => id !== raterId);
  if (!needsMoreRaters(texts.length, raters.size, perText) && others.some((id) => getProgress(texts, all, id, perText).open.length > 0)) {
    return {
      text: others.length === 1
        ? "Vraag je collega om verder te vergelijken: die heeft nog paren over."
        : "Vraag je collega's om verder te vergelijken: zij hebben nog paren over.",
    };
  }
  if (together && others.length === 0) return { text: "Open het bestand van je collega zodra je het terug hebt.", button: "Bestand openen" };
  return { text: `Laat ${others.length > 0 ? "nog" : "ook"} een collega meebeoordelen.`, button: "Deel met collega" };
}

/** Het doel in gewone taal: totaal, aantal per persoon en of er collega's bij moeten */
export function comparisonAdvice(texts: number, raters: number, perText: number): string {
  const { total, raters: needed, each } = workload(texts, perText);
  const goal = `Doel: elke tekst gemiddeld ${perText} keer vergelijken.`;
  if (needsMoreRaters(texts, raters, perText)) {
    return `${goal} Met ${texts} teksten zijn daar minstens ${needed} beoordelaars voor nodig, ieder ca. ${each} ${each === 1 ? "vergelijking" : "vergelijkingen"}.`;
  }
  return raters > 1
    ? `${goal} Dat zijn samen ca. ${total} vergelijkingen, met ${raters} beoordelaars ca. ${Math.ceil(total / raters)} per persoon.`
    : `${goal} Dat zijn ca. ${total} vergelijkingen. Met een collega erbij is dat ca. ${Math.ceil(total / 2)} per persoon.`;
}
