// src/lib/per-text.ts
// Hoe vaak elke tekst gemiddeld wordt vergeleken: de keuze van de docent, met een schatting vooraf van werk en zekerheid.

import type { Assignment } from "@/lib/db";

type WithChoice = Pick<Assignment, "comparisonsPerText" | "gradesShown" | "together">;

/** Opdrachten van vóór deze keuze, en bestanden zonder dit gegeven: daar gold altijd 20 */
const WITHOUT_CHOICE = 20;
/** De eerste ronde: genoeg voor drie groepen */
const FIRST_ROUND = 7;
export const PER_TEXT_MAX = 20; // verder reiken het onderzoek en de simulatie niet
/** Onder dit gemiddelde geeft de app drie groepen in plaats van cijfers */
export const GRADES_FROM = 10;

function choiceOf(assignment?: WithChoice): number | undefined {
  const chosen = assignment?.comparisonsPerText;
  return Number.isInteger(chosen) && chosen! >= 1 && chosen! <= PER_TEXT_MAX ? chosen : undefined;
}
/** Bij een heel kleine groep gekozen en later teksten erbij: dan geldt weer de gewone ondergrens */
export const perTextOf = (assignment: WithChoice | undefined, texts: number): number =>
  Math.max(minPerText(texts), choiceOf(assignment) ?? WITHOUT_CHOICE);
/** Van vóór de keuze: die opdracht toont altijd cijfers */
export const hasNoChoice = (assignment?: WithChoice) => choiceOf(assignment) === undefined;

const average = (counts: number[]) => counts.reduce((a, b) => a + b, 0) / Math.max(1, counts.length);

/** Oudere opdrachten zonder keuze houden altijd hun cijfers, en wie al cijfers zag ook */
export const groupsOnly = (assignment: WithChoice | undefined, counts: number[]) =>
  !hasNoChoice(assignment) && !assignment?.gradesShown && average(counts) < GRADES_FROM;

/** Wie alleen werkt krijgt elk paar één keer, dus elke tekst hoogstens dit aantal keer */
const mostAlone = (texts: number) => Math.max(1, texts - 1);
/** Onder 5 is niets onderzocht; alleen een heel kleine groep kan niet meer */
export const minPerText = (texts: number) => Math.min(5, mostAlone(texts));
/** Voorstel dat ook alleen haalbaar is */
export const suggestedPerText = (texts: number) => Math.min(FIRST_ROUND, mostAlone(texts));

/** Zo vaak komt elke tekst minstens aan de beurt, ook als het gemiddelde al is gehaald */
export const leastPerText = (perText: number) => Math.round(perText * 0.7);

/** Hoeveel keuzes, en met hoeveel mensen dat minstens moet omdat ieder elk paar één keer krijgt */
export function workload(texts: number, perText: number) {
  const total = Math.ceil((texts * perText) / 2);
  const raters = Math.ceil(perText / mostAlone(texts));
  return { total, raters, each: Math.ceil(total / raters) };
}

/**
 * Met hoeveel mensen het werk wordt verdeeld: ieder stopt bij zijn deel, want wie los van elkaar werkt ziet niet wat de
 * ander al deed. Oudere opdrachten zonder keuze kennen geen deel, en wie koos voor "Toch alleen verder" (together: false) ook niet.
 */
export const ratersPlanned = (assignment: WithChoice | undefined, texts: number): number =>
  hasNoChoice(assignment) || assignment?.together === false ? 1 : Math.max(workload(texts, perTextOf(assignment, texts)).raters, assignment?.together ? 2 : 1);

/** Kunnen zoveel beoordelaars het gemiddelde voor cijfers halen? */
export const canReachGrades = (texts: number, raters: number) => raters * mostAlone(texts) >= GRADES_FROM;

/** Minuten per keuze; twee studies met lange schooltaken kwamen uit op 2,1 en 3,65 */
const MINUTES = [2, 4];

/** Ruwe tijd, naar hele vijf minuten of halve uren */
export function timeFor(choices: number): string {
  const [low, high] = MINUTES.map((m) => m * choices);
  const inHours = high >= 90;
  const round = (minutes: number) => inHours ? Math.max(0.5, Math.round(minutes / 30) / 2) : Math.max(5, Math.round(minutes / 5) * 5);
  const [from, to] = [round(low), round(high)].map((n) => String(n).replace(".", ","));
  return `${from === to ? to : `${from} tot ${to}`} ${inHours ? "uur" : "minuten"}`;
}

/**
 * Wat je van de uitslag mag verwachten, in drie grove stappen. Uit onderzoek en een simulatie met de rekenkern van deze
 * app: 60 tot 65% van de teksten in het juiste derde deel bij 5 tot 7 keer, 70 tot 75% bij 14 tot 20 keer. Fijner kan
 * niet eerlijk: de uitkomst hangt sterk af van de klas en van hoe eens docenten het zijn.
 */
export function outlook(perText: number) {
  if (perText < GRADES_FROM) return {
    level: 1,
    label: "Eerste indruk",
    result: "Drie groepen en een lijst met twijfelgevallen, geen cijfers.",
    child: "Dan weet je ongeveer wie bij de langen hoort, wie bij de middelsten en wie bij de korten. Wie er precies naast wie staat, weet je nog niet.",
    thirds: "ongeveer 6 van de 10",
  };
  if (perText < 14) return {
    level: 2,
    label: "Redelijk beeld",
    result: "Een volgorde met cijfers. De cijfers geven alleen een richting.",
    child: "Dan klopt de rij al aardig. Kinderen die bijna even lang zijn, staan soms nog verkeerd om.",
    thirds: "6 of 7 van de 10",
  };
  return {
    level: 3,
    label: "Vrij stevig beeld",
    result: "Een volgorde met cijfers. Een klein verschil in cijfer zegt weinig.",
    child: "Dan klopt de rij meestal goed. Alleen kinderen die bijna even lang zijn, blijven lastig.",
    thirds: "ongeveer 7 van de 10",
  };
}

/** Bij weinig vergelijkingen hoort deze waarschuwing bij de cijfers te blijven staan, ook in de downloads */
export function gradeCaution(counts: number[]): string | null {
  return outlook(average(counts)).level < 3
    ? `De teksten zijn gemiddeld ${Math.floor(average(counts))} keer vergeleken. De cijfers geven dan alleen een richting.`
    : null;
}
