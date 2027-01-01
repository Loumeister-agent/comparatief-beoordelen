// Opmerkingen bij het vergelijken: van wie ze zijn, en welke je kunt hergebruiken.
import { remarkKey } from "./class-picture";
import type { Assignment, Judgement, Text } from "./db";
import { getOwnJudgements } from "./effective-judgements";
import { coverStudents } from "./known-names";
import { hasNoChoice, perTextOf, ratersPlanned, workload } from "./per-text";
import { getProgress } from "./reliability-status";

export const OTHERS_HIDDEN = "Opmerkingen van een collega zie je zodra jouw ronde klaar is.";

/**
 * Pas na de eigen ronde zijn opmerkingen van een ander te zien, want die kunnen de volgende keuzes sturen. Klaar is wie geen
 * paren meer krijgt. Wie zelf de opdracht maakte, is ook klaar met het eigen deel: een collega kan minder doen dan beloofd.
 * Een ronde is er niet in de oefening, en in een eigen opdracht die niet is gedeeld, van vóór de keuze per tekst is, of waarbij
 * deze browser niet weet wie je bent (een teruggezette back-up): eigen werk mag niet verdwijnen.
 */
export function ownRoundDone(assignment: Assignment, texts: Text[], all: Judgement[], raterId: string, received: boolean): boolean {
  if (assignment.practice || (!received && (hasNoChoice(assignment) || assignment.together === undefined))) return true;
  const perText = perTextOf(assignment, texts.length);
  const planned = ratersPlanned(assignment, texts.length);
  const { open, shareDone } = getProgress(texts, all, raterId, perText, planned);
  if (open.length === 0 || shareDone) return true;
  if (received) return false;
  const votes = getOwnJudgements(all);
  const own = votes.filter((j) => j.raterId === raterId).length;
  if (own === 0 && raterId === "rater-anon") return true;
  const raters = new Set([raterId, ...votes.map((j) => j.raterId)]).size;
  return own >= Math.ceil(workload(texts.length, perText).total / Math.max(planned, raters));
}

/** Zonder naam is in je eigen opdracht niet te zien van wie een opmerking is; dan blijft die staan */
export const mayReadOf = (roundDone: boolean, ownRater: string, received: boolean) => (raterId?: string) =>
  roundDone || !raterId || raterId === ownRater || (raterId === "rater-anon" && !received);

/** Opmerkingen per tekst; oude oordelen hebben er één voor het hele paar */
export const commentsOf = (j: Judgement): [number, string][] => {
  const shared = !j.commentA && !j.commentB ? j.comment : undefined;
  return [[j.textAId, j.commentA || shared || ""], [j.textBId, j.commentB || shared || ""]];
};

/** Strenger dan bij het afdekken: "Jong" als achternaam telt ook vooraan de zin. Een keuze minder kost niets. */
const hasName = (text: string, names: Set<string>) => {
  const words = text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const strict = ["x", ...words.map(w => w.charAt(0).toUpperCase() + w.slice(1))].join(" ");
  return coverStudents(strict, names) !== strict;
};

/**
 * Eigen eerdere opmerkingen om opnieuw te gebruiken, de vaakst gebruikte eerst. Niet wat je over een van de teksten
 * in beeld schreef, want dat kan de keuze sturen, en niets met een bekende naam.
 */
export function reusableRemarks(own: Judgement[], onScreen: (number | undefined)[], names: Set<string>, max = 4): string[] {
  // Per regel: een opmerking van twee regels bestaat vaak uit twee eerder gebruikte
  const all = own.flatMap(commentsOf).flatMap(([id, comment]) => comment.split("\n").map(line => ({ id, text: line.trim() }))).filter(c => c.text);
  const hidden = new Set(all.filter(c => onScreen.includes(c.id)).map(c => remarkKey(c.text)));
  const found = new Map<string, { text: string; texts: Set<number> }>();
  for (const { id, text } of all) {
    const key = remarkKey(text);
    if (hidden.has(key) || hasName(text, names)) continue;
    const same = found.get(key);
    if (same) same.texts.add(id);
    else found.set(key, { text, texts: new Set([id]) });
  }
  return [...found.values()].sort((a, b) => b.texts.size - a.texts.size).slice(0, max).map(r => r.text);
}
