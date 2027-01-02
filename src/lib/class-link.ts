// Twee klassen op één schaal. Elke opdracht houdt haar eigen uitslag; alleen de afstand tussen de twee schalen wordt geschat,
// uit keuzes tussen teksten van de ene en de andere klas.
import { gradeCurve, gradeError } from "@/lib/anchor-grading";
import { saveAssignmentMeta } from "@/lib/assignment-meta";
import { backSubstitutionTranspose, choleskyDecompose, forwardSubstitution } from "@/lib/bradley-terry";
import { type GradedClass, gradeClass } from "@/lib/class-results";
import { type Assignment, type BetweenChoice, db, type Text } from "@/lib/db";
import { isConnected } from "@/lib/graph";
import { average, GRADES_FROM, groupsOnly } from "@/lib/per-text";

const LAMBDA = 0.1; // gelijk aan de uitslag zelf

/** Zoveel keuzes voor een eerste antwoord; daarna per tien, tot de marge nauwelijks nog kleiner wordt (klassen-vergelijken.md) */
export const FIRST_CHOICES = 20;
export const MORE_CHOICES = 10;
export const MOST_CHOICES = 40;
/**
 * De paren die de app binnen een klas kiest, rekken de uitslag op; keuzes tussen klassen doen dat niet. Zonder deze factor
 * kwam een verschil van een heel punt in de simulatie als ongeveer driekwart punt uit de berekening.
 */
const STRETCH = 1.25;
/** Zoveel standaardfouten aan elke kant: in de simulatie lag het echte verschil daar in ongeveer 9 van de 10 gevallen of vaker tussen */
export const MARGIN = 2;
/** Ligt de marge met de onderkant hieronder, dan kan een gemeld verschil ook heel klein zijn (klassen-vergelijken.md) */
export const TINY = 0.3;
/** Voor twee losse leerlingen; "waarschijnlijk hoger" klopte daarmee in de simulatie in ongeveer 9 van de 10 gevallen of vaker */
const STUDENT_MARGIN = 1.64;

/** Een keuze: won is 1 als a beter is, 0 als b beter is en 0,5 bij gelijkwaardig */
export interface Choice { a: number; b: number; won: number }
export interface Placed { textId: number; theta: number }

/**
 * Hoeveel hoger de tweede klas ligt dan de eerste, op de schaal van de uitslag, met één standaardfout.
 * Rekent met alle keuzes tegelijk: zo telt ook mee hoe onzeker de plek van elke tekst in de eigen klas is.
 */
export function fitShift(first: number[], second: number[], within: Choice[], between: Choice[]): { shift: number; error: number } {
  const index = new Map([...first, ...second].map((id, i) => [id, i]));
  const gap = index.size; // laatste onbekende: de afstand tussen de klassen
  const rows = [
    ...within.map((c) => ({ plus: [index.get(c.a)!], minus: [index.get(c.b)!], won: c.won })),
    // a hoort hier altijd bij de eerste klas
    ...between.map((c) => ({ plus: [index.get(c.a)!], minus: [index.get(c.b)!, gap], won: c.won })),
  ];
  const beta = new Array<number>(gap + 1).fill(0);
  let L: number[][] | null = null;
  for (let round = 0; round < 50; round++) {
    const H = beta.map((_, i) => beta.map((_, j) => (i === j ? LAMBDA : 0)));
    const gradient = beta.map((b) => -LAMBDA * b);
    for (const { plus, minus, won } of rows) {
      const x = [...plus.map((i) => [i, 1]), ...minus.map((i) => [i, -1])];
      const p = 1 / (1 + Math.exp(-x.reduce((sum, [i, sign]) => sum + sign * beta[i], 0)));
      for (const [i, s] of x) {
        gradient[i] += s * (won - p);
        for (const [j, t] of x) H[i][j] += s * t * p * (1 - p);
      }
    }
    L = choleskyDecompose(H)!;
    const step = backSubstitutionTranspose(L, forwardSubstitution(L, gradient));
    const size = Math.max(...step.map(Math.abs));
    step.forEach((d, i) => { beta[i] += d / Math.max(1, size); }); // hoogstens 1 per keer, zodat de stap niet doorschiet
    if (size < 1e-7) break;
  }
  const weights = beta.map((_, i) => (i === gap ? 1 : i < first.length ? -1 / first.length : 1 / second.length));
  const half = forwardSubstitution(L!, weights);
  return {
    shift: STRETCH * weights.reduce((sum, w, i) => sum + w * beta[i], 0),
    error: STRETCH * Math.sqrt(half.reduce((sum, v) => sum + v * v, 0)),
  };
}

/**
 * Het volgende paar: teksten op dezelfde plek in hun eigen klas, en elke tekst even vaak. Bewust niet bijgestuurd met de
 * tussenstand: dat leek zuiniger, maar hield in de simulatie toevallige uitschieters in stand en maakte de marge te klein.
 */
export function nextBetween(first: Placed[], second: Placed[], done: Pick<Choice, "a" | "b">[]): { a: number; b: number } | null {
  const seen = new Set(done.map((c) => `${c.a}-${c.b}`));
  const times = (id: number) => done.filter((c) => c.a === id || c.b === id).length;
  const options = first.flatMap((a) => second.filter((b) => !seen.has(`${a.textId}-${b.textId}`)).map((b) => ({
    a: a.textId, b: b.textId, score: Math.abs(a.theta - b.theta) + times(a.textId) + times(b.textId),
  })));
  options.sort((x, y) => x.score - y.score);
  return options[0] ?? null;
}

export type Verdict = "differs" | "holds" | "open";
/** Waarschijnlijk een verschil, of waarschijnlijk minder dan een heel punt, of nog niet te zeggen */
export const verdictOf = (difference: number, margin: number): Verdict =>
  Math.abs(difference) > margin ? "differs" : Math.abs(difference) + margin < 1 ? "holds" : "open";

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const MARKS = [5.5, 7, 8];

/** Cijfer bij elke plek op de eigen schaal; buiten de teksten van de klas weten we niets, dus daar geldt het uiteinde */
function scaleOf({ bt, anchors, grading }: GradedClass) {
  const curve = gradeCurve(bt, anchors, grading);
  const thetas = bt.map((r) => r.theta);
  const [low, high] = [Math.min(...thetas), Math.max(...thetas)];
  const [min, max] = grading.band ? [1, 10] : [grading.min, grading.max];
  const inside = (grade: number) => Math.min(max, Math.max(min, grade));
  return { low, high, min, max, curve, inside, grade: (theta: number) => inside(curve(Math.min(high, Math.max(low, theta)))) };
}

export interface LoadedClass {
  assignment: Assignment;
  texts: Text[];
  graded?: GradedClass; // ontbreekt zolang de app voor deze klas geen cijfers toont
  ready: boolean; // genoeg om cijfers van twee klassen te vergelijken
  between: BetweenChoice[];
}

export async function loadClass(assignmentId: number): Promise<LoadedClass | undefined> {
  const assignment = await db.assignments.get(assignmentId);
  if (!assignment) return undefined;
  const texts = await db.texts.where("assignmentId").equals(assignmentId).toArray();
  const judgements = await db.judgements.where("assignmentId").equals(assignmentId).toArray();
  const meta = await db.assignmentMeta.get(assignmentId);
  const all = judgements.length > 0 ? gradeClass(assignment, texts, judgements, meta) : undefined;
  const graded = all && !groupsOnly(assignment, all.counts) ? all : undefined;
  return {
    assignment, texts, graded, between: meta?.between ?? [],
    ready: !!graded && average(graded.counts) >= GRADES_FROM && new Set(graded.shown).size > 1 && isConnected(graded.placed, graded.between),
  };
}

/** Welk cijfer gelijk werk in de tweede klas krijgt, vergeleken met de eerste. difference is negatief als de tweede klas lager cijfert. */
export function linkClasses(first: GradedClass, second: GradedClass, between: Choice[]) {
  const ids = (c: GradedClass) => c.bt.map((r) => r.textId);
  const within = [first, second].flatMap((c) => c.between.map((j) => ({ a: j.textAId, b: j.textBId, won: wonBy(j.winner) })));
  const { shift, error } = fitShift(ids(first), ids(second), within, between);
  const [a, b] = [scaleOf(first), scaleOf(second)];
  // Alleen waar beide klassen teksten hebben; overlappen ze nergens, dan over alles
  const places = [...first.bt.map((r) => r.theta), ...second.bt.map((r) => r.theta + shift)];
  const shared = places.filter((t) => t >= Math.max(a.low, b.low + shift) && t <= Math.min(a.high, b.high + shift));
  const difference = mean((shared.length ? shared : places).map((t) => b.grade(t - shift) - a.grade(t)));
  const perPoint = mean([a, b].map((s) => Math.abs(s.grade(s.high) - s.grade(s.low)) / (s.high - s.low)));
  const margin = MARGIN * error * perPoint;

  const rows = MARKS.flatMap((mark) => {
    if (a.grade(a.low) > mark || a.grade(a.high) < mark) return [];
    let [from, to] = [a.low, a.high];
    for (let i = 0; i < 40; i++) { const middle = (from + to) / 2; if (a.grade(middle) < mark) from = middle; else to = middle; }
    const place = to - shift;
    if (place < b.low || place > b.high) return [];
    const grade = b.grade(place);
    const around = gradeError(b.curve, { theta: place, standardError: MARGIN * error }, second.bt); // op een steil stuk groter
    return [{ mark, grade, low: b.inside(grade - around), high: b.inside(grade + around) }];
  });
  return { shift, error, difference, margin, verdict: verdictOf(difference, margin), rows };
}

export type ClassLink = ReturnType<typeof linkClasses>;

/**
 * Het cijfer voor een plek op de schaal van een klas, met één standaardfout naar elke kant. Voorbij de sterkste of zwakste tekst weten
 * we het cijfer niet: die kant is dan open (behalve bij een 10 of 1). Ligt de plek zelf daar, dan blijft alleen "minstens" of "hoogstens" over.
 */
function convert(scale: ReturnType<typeof scaleOf>, place: number, error: number) {
  const [grade, low, high] = [place, place - error, place + error].map(scale.grade);
  // 0,05: wat als een 10,0 of 1,0 op het scherm staat, geldt als het uiterste
  const openLow = place - error < scale.low && scale.grade(scale.low) > scale.min + 0.05;
  const openHigh = place + error > scale.high && scale.grade(scale.high) < scale.max - 0.05;
  const bound = openHigh && place > scale.high ? "atLeast" as const : openLow && place < scale.low ? "atMost" as const : undefined;
  // Niets te zeggen als beide kanten open zijn, of als vaste cijfers de volgorde omdraaien
  if ((bound && openLow && openHigh) || scale.grade(scale.high) < scale.grade(scale.low)) return undefined;
  return { grade: bound === "atLeast" ? low : bound ? high : grade, low, high, openLow, openHigh, bound };
}

/** Twee losse leerlingen: het cijfer van de tweede in de maat van de eerste klas, en wie waarschijnlijk hoger staat */
export function compareStudents(first: GradedClass, second: GradedClass, link: ClassLink, a: number, b: number) {
  const [left, right] = [first.bt.find((r) => r.textId === a), second.bt.find((r) => r.textId === b)];
  if (!left || !right) return null;
  const place = right.theta + link.shift;
  const own = Math.hypot(right.standardError, link.error);
  const apart = left.theta - place;
  const clear = Math.abs(apart) > STUDENT_MARGIN * Math.hypot(left.standardError, own);
  return {
    converted: convert(scaleOf(first), place, own),
    better: !clear ? null : apart > 0 ? "a" as const : "b" as const,
  };
}

const wonBy = (winner: BetweenChoice["winner"]) => (winner === "A" ? 1 : winner === "B" ? 0 : 0.5);

const keyOf = (c: BetweenChoice) => `${[c.a, c.b].sort().join("-")}|${c.raterId}`;
/** Per paar en beoordelaar telt de nieuwste keuze */
export const mergeBetween = (...lists: BetweenChoice[][]): BetweenChoice[] => {
  const merged = new Map<string, BetweenChoice>();
  for (const c of lists.flat()) if ((merged.get(keyOf(c))?.at ?? -1) < c.at) merged.set(keyOf(c), c);
  return [...merged.values()].sort((x, y) => x.at - y.at);
};

/** Uit een bestand, dus invoer van buiten: alleen wat klopt */
export const readBetween = (value: unknown): BetweenChoice[] =>
  (Array.isArray(value) ? value : []).flatMap((c: Partial<BetweenChoice> | null): BetweenChoice[] =>
    c && [c.a, c.b].every((m) => typeof m === "string" && /^[0-9a-f]{8}$/.test(m)) && c.a !== c.b
      && ["A", "B", "EQUAL"].includes(c.winner!) && typeof c.raterId === "string" && Number.isSafeInteger(c.at)
      && c.at! <= Date.now() + 86_400_000 // een keuze uit de toekomst zou altijd de nieuwste blijven
      ? [{ a: c.a!, b: c.b!, winner: c.winner!, raterId: c.raterId, at: c.at! }] : []);

/** De keuzes tussen deze twee klassen, met de tekst uit de eerste klas steeds als a. marks: kenmerk -> tekst-id, per klas */
export function resolveBetween(choices: BetweenChoice[], first: Map<string, number>, second: Map<string, number>): Choice[] {
  return choices.flatMap((c) => {
    const won = wonBy(c.winner);
    if (first.has(c.a) && second.has(c.b)) return [{ a: first.get(c.a)!, b: second.get(c.b)!, won }];
    if (first.has(c.b) && second.has(c.a)) return [{ a: first.get(c.b)!, b: second.get(c.a)!, won: 1 - won }];
    return [];
  });
}

/** change krijgt wat er bij de opdracht staat; zo blijven beide klassen gelijk, ook als er in een ander tabblad iets bij kwam */
export const changeBetween = (assignmentIds: number[], change: (choices: BetweenChoice[]) => BetweenChoice[]) =>
  db.transaction("rw", db.assignmentMeta, async () => {
    for (const id of assignmentIds) await saveAssignmentMeta(id, { between: change((await db.assignmentMeta.get(id))?.between ?? []) });
  });
