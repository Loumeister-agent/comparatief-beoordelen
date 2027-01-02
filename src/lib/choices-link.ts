// Oordelen terugsturen als link: alleen wie welke tekst koos en wanneer, achter de # zodat de webserver het niet krijgt.
// De teksten zelf staan al bij de ontvanger; elke tekst gaat mee als kort kenmerk, zonder inhoud of naam.
import { db, type Assignment, type Judgement, type Text } from "@/lib/db";
import { judgementKey } from "@/lib/exportImport";
import { toSendBack } from "@/lib/received";
import { pairKey } from "@/lib/utils";

const PREFIX = "#keuzes=";
// shortcut: 2000 tekens is een voorzichtige grens voor mail- en chatprogramma's, niet gemeten; daarboven blijft het bestand
const MAX_LENGTH = 2000;
const WINNERS = ["A", "B", "EQUAL"] as const;

async function digest(value: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...bytes.slice(0, 4)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Gelijk bij afzender en ontvanger: het uploadmoment met de getypte tekst. Papier en foto's hebben geen tekst. Daar telt de
 * naam, samen met de sleutel uit het deelbestand: zonder die sleutel was de naam met een klassenlijst te raden.
 */
export const marksOf = (texts: Text[], key?: string) => Promise.all(texts.map((t) =>
  digest(JSON.stringify([new Date(t.createdAt).getTime(), t.content || [key, t.anonymizedName]]))));

const toBase64 = (value: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(value))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64 = (value: string) =>
  new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

/** Elk oordeel heeft vooraan een vast aantal tekens voor het paar, de beoordelaar en de keuze */
const widthFor = (texts: number, raters: number) => (texts * texts * raters * WINNERS.length - 1).toString(36).length;

/** null: dit past niet in een link, dan blijft het bestand over. 'no-key': na opnieuw delen kan het wel */
export async function makeChoicesLink(assignmentId: number): Promise<{ link: string; names: string[] } | "no-key" | null> {
  const { texts, judgements } = await toSendBack(assignmentId);
  judgements.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  // Een eindoordeel vervangt keuzes van anderen; dat gaat niet via een link
  if (judgements.length === 0 || judgements.some((j) => j.isFinal)) return null;
  // Keuzes tussen oud en nieuw staan op de tekst en gaan alleen mee met het bestand
  if (texts.some((t) => t.revision?.choices.length)) return null;

  // Gedeeld met een oudere versie van de app: geen sleutel
  const key = (await db.assignments.get(assignmentId))?.linkKey;
  if (!key && texts.some((t) => !t.content)) return "no-key";
  const own = await marksOf(texts, key);
  const marks = [...own].sort(); // de volgorde van uploaden zou met een klassenlijst verraden wie wie is
  if (new Set(marks).size < marks.length) return null; // twee teksten niet uit elkaar te houden

  const raterOf = (j: Judgement) => JSON.stringify([j.raterId ?? "", j.raterName ?? ""]);
  const raters = [...new Set(judgements.map(raterOf))];
  const index = new Map(texts.map((t, i) => [t.id!, marks.indexOf(own[i])]));
  const width = widthFor(texts.length, raters.length);
  let time = judgements[0].createdAt.getTime();
  const start = time.toString(36);
  const choices = judgements.map((j) => {
    const pair = index.get(j.textAId)! * texts.length + index.get(j.textBId)!;
    const code = (pair * raters.length + raters.indexOf(raterOf(j))) * WINNERS.length + WINNERS.indexOf(j.winner);
    const passed = j.createdAt.getTime() - time;
    time += passed;
    return code.toString(36).padStart(width, "0") + passed.toString(36);
  });

  const body = [marks.join(""), toBase64(`[${raters.join()}]`), start, choices.join("-")].join(".");
  const code = `1.${await digest(body)}.${body}`;
  const link = `${location.origin}${import.meta.env.BASE_URL}${PREFIX}${code}`;
  // Wat de ontvanger zou weigeren, geven we niet mee
  return link.length <= MAX_LENGTH && typeof await readChoices(code) === "object"
    ? { link, names: [...new Set(judgements.map((j) => j.raterName!))] } : null;
}

export const codeFrom = (hash: string) => hash.startsWith(PREFIX) ? hash.slice(PREFIX.length) : null;

/** Buiten de router om geplakt. Niet bij #footnote-2: dat is een voetnoot in een Word-tekst, en herladen zou getypte opmerkingen wissen. */
export const isPastedLink = () => window.history.state?.idx == null && (codeFrom(window.location.hash) !== null || window.location.hash.startsWith("#deel="));

export interface Choice extends Pick<Judgement, "winner" | "raterId" | "raterName" | "createdAt" | "comment" | "commentA" | "commentB"> { a: string; b: string }

export const isLabel = (s: unknown): s is string => typeof s === "string" && !!s.trim() && s.length <= 100 && !/\p{C}/u.test(s);
export const isRaterId = (s: unknown): s is string => isLabel(s) && s.startsWith("rater-");
/** Een oordeel uit de toekomst zou altijd het nieuwste blijven; een dag speling voor een klok die voorloopt */
export const isPast = (time: number) => time <= Date.now() + 86_400_000;

/** De link is invoer van buiten: alles wat niet precies klopt, wordt geweigerd */
export async function readChoices(code: string): Promise<Choice[] | "broken" | "version"> {
  if (/^[2-9]\./.test(code)) return "version";
  const parts = /^1\.([0-9a-f]{8})\.(((?:[0-9a-f]{8})+)\.([\w-]+)\.([0-9a-z]{1,9})\.([0-9a-z]+(?:-[0-9a-z]+)*))$/.exec(code.slice(0, MAX_LENGTH + 1));
  if (!parts || code.length > MAX_LENGTH || parts[1] !== await digest(parts[2])) return "broken";
  try {
    const marks = parts[3].match(/.{8}/g)!;
    const raters: unknown = JSON.parse(fromBase64(parts[4]));
    const valid = Array.isArray(raters) && raters.length > 0 && raters.every((r) => Array.isArray(r) && r.length === 2 &&
      isRaterId(r[0]) && isLabel(r[1]));
    if (!valid || new Set(marks).size < marks.length) return "broken";

    const n = marks.length;
    const width = widthFor(n, raters.length);
    let time = parseInt(parts[5], 36);
    return parts[6].split("-").map((choice) => {
      const code = parseInt(choice.slice(0, width), 36);
      time += parseInt(choice.slice(width), 36);
      const rest = Math.floor(code / WINNERS.length);
      const pair = Math.floor(rest / raters.length);
      const [a, b] = [Math.floor(pair / n), pair % n];
      if (!(a < n) || a === b || !isPast(time)) throw new Error("Ongeldig oordeel");
      const [raterId, raterName] = raters[rest % raters.length];
      return { a: marks[a], b: marks[b], winner: WINNERS[code % WINNERS.length], raterId, raterName, createdAt: new Date(time) };
    });
  } catch {
    return "broken";
  }
}

export interface ChoicesTarget {
  assignment: Assignment;
  texts: Text[];
  judgements: Judgement[];
  /** Oordelen die er nog niet staan */
  fresh: Judgement[];
  /** Aantal oordelen over een tekst die hier ontbreekt */
  missing: number;
}

/** De opdrachten met deze teksten, de best passende eerst; meer dan een als dezelfde teksten er vaker staan */
export async function findTargets(choices: Choice[], assignments?: Assignment[]): Promise<ChoicesTarget[]> {
  const targets: ChoicesTarget[] = [];
  for (const assignment of assignments ?? await db.assignments.toArray()) {
    const texts = await db.texts.where("assignmentId").equals(assignment.id!).toArray();
    const marks = await marksOf(texts, assignment.linkKey);
    const idOf = (mark: string) => marks.indexOf(mark) === marks.lastIndexOf(mark) ? texts[marks.indexOf(mark)]?.id : undefined;
    const judgements = choices.flatMap(({ a, b, ...choice }): Judgement[] => {
      const [textAId, textBId] = [idOf(a), idOf(b)];
      return textAId && textBId
        ? [{ ...choice, assignmentId: assignment.id!, textAId, textBId, pairKey: pairKey(textAId, textBId), source: "human", isFinal: false }]
        : [];
    });
    const known = new Set((await db.judgements.where("assignmentId").equals(assignment.id!).toArray()).map((j) => judgementKey(j.textAId, j.textBId, j)));
    targets.push({
      assignment, texts, judgements,
      fresh: judgements.filter((j) => !known.has(judgementKey(j.textAId, j.textBId, j))),
      missing: choices.length - judgements.length,
    });
  }
  return targets.filter((t) => t.judgements.length > 0).sort((a, b) => b.judgements.length - a.judgements.length);
}

/** Als bestand, zodat een link op precies dezelfde manier wordt samengevoegd als een teruggestuurd bestand */
export const choicesFile = ({ assignment, texts, judgements }: ChoicesTarget) =>
  new File([JSON.stringify({ assignment, texts: texts.map(({ pages, revision, ...text }) => text), judgements })], "oordelen.json");
