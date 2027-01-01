// Het bord: wat de klas te zien krijgt. Alleen een lespunt, een vraag en teksten als A, B en C; nooit een naam, cijfer, rang of groep.
import { db, type Text } from "./db";
import { coverStudents, cutHtml, cutText, findNames, knownNames, ORDINARY, type Cut } from "./known-names";
import { PRACTICE_TEXTS } from "./practice";

export type BoardText = Pick<Text, "content" | "contentHtml" | "pages">;

/** Blijft in dit tabblad staan, zodat verversen het bord niet wist. Bevat verwijzingen, geen teksten. */
export interface BoardChoice {
  from: string; // de pagina waar de docent het bord klaarzette
  point?: string; // met teksten erbij pas in beeld na "Toon lespunt"
  question?: string;
  more?: string[]; // vragen die daarna komen
  assignmentId?: number;
  texts: string[]; // in de volgorde op het bord, zie refTo
  saved?: string; // het lespunt bij de opdracht op dat moment; is dat intussen anders, dan geldt het nieuwe
  open?: boolean; // de beamer kan nog aan staan: eerst een leeg scherm, zie AfterBoard
}

export const MAX_ON_BOARD = 3;
export const LETTERS = ["A", "B", "C"];

export const refTo = { text: (id: number) => `tekst:${id}`, example: (key: string) => `voorbeeld:${key}`, invented: (index: number) => `verzonnen:${index}` };

const KEY = "bord";

const save = (choice: BoardChoice) => sessionStorage.setItem(KEY, JSON.stringify(choice));

export function openBoard(choice: BoardChoice, navigate: (path: string) => void) {
  save(choice);
  navigate("/bord");
}

/** Aan zodra het bord in beeld is, ook met "volgende" van de browser; uit als de docent de beamer heeft uitgezet */
export function setBoardOpen(open: boolean) {
  const choice = readBoard();
  if (choice) save({ ...choice, open });
}

export function readBoard(): BoardChoice | null {
  try {
    const choice = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return Array.isArray(choice?.texts) ? choice : null;
  } catch {
    return null;
  }
}

/** all: woorden uit de bestandsnamen en de namenlijst; words: welke daarvan in de teksten ook een gewoon woord zijn */
export interface BoardNames { all: Set<string>; words: Set<string> }

export function boardNames(texts: Text[], shared?: string[]): BoardNames {
  const sure = knownNames(texts, shared);
  const all = [...knownNames(texts.map((t) => ({ ...t, content: "" })), shared)];
  // Een woord dat in een titel en in de halve klas zonder hoofdletter staat, zoals "ik", is geen naam. "de groot" kan dat wel zijn.
  const lowercase = (text: string) => new Set((text.match(/[\p{L}\p{M}]+/gu) ?? []).filter((w) => /^\p{Ll}/u.test(w)));
  const used = texts.map((t) => lowercase(t.content));
  const titles = lowercase(texts.map((t) => `${t.originalFilename ?? ""} ${t.anonymizedName}`).join(" "));
  const common = (word: string) => !ORDINARY.has(word) && titles.has(word) && used.filter((found) => found.has(word)).length >= Math.max(3, texts.length / 2);
  const words = all.filter((name) => !sure.has(name));
  const noName = new Set(words.filter(common));
  return { all: new Set(all.filter((name) => !noName.has(name))), words: new Set(words) };
}

/** Voor het lespunt en de vraag */
export const coverOnBoard = (text: string, { all, words }: BoardNames) => coverStudents(text, all, "", words);

/**
 * Alleen de inhoud, strenger afgedekt dan bij het vergelijken: ook "groetjes noor", want de klas kijkt mee.
 * Zonder links en omschrijvingen: daar kan een mailadres in staan, en een klik zou het bord verlaten.
 */
export function forBoard({ content, contentHtml, pages }: BoardText, { all, words }: BoardNames): BoardText {
  const find = (text: string): Cut[] => [
    ...[...text.matchAll(/\S+@\S+\.\p{L}+/gu)].map((m) => ({ from: m.index, to: m.index + m[0].length, by: "[mailadres]" })),
    ...findNames(text, all, true, words),
  ];
  const covered = cutText(content, find(content));
  if (!contentHtml) return { content: covered, pages };
  const { body } = new DOMParser().parseFromString(contentHtml, "text/html");
  for (const el of body.querySelectorAll("*")) for (const name of ["href", "alt", "title"]) el.removeAttribute(name);
  cutHtml(body, find);
  return { content: covered, contentHtml: body.innerHTML, pages };
}

/** De namen uit alle opdrachten samen, voor een tekst die nergens bij hoort. Per opdracht bepaald, want wat een gewoon woord is, verschilt per klas. */
export async function namesInApp(): Promise<BoardNames> {
  const perClass = await Promise.all((await db.assignments.toArray()).map(async (a) =>
    boardNames(await db.texts.where("assignmentId").equals(a.id!).toArray(), a.names)));
  return { all: new Set(perClass.flatMap((n) => [...n.all])), words: new Set(perClass.flatMap((n) => [...n.words])) };
}

export async function loadBoardTexts({ assignmentId, texts: refs }: BoardChoice): Promise<BoardText[]> {
  const texts = assignmentId ? await db.texts.where("assignmentId").equals(assignmentId).toArray() : [];
  const names = boardNames(texts, assignmentId ? (await db.assignments.get(assignmentId))?.names : undefined);
  const found = await Promise.all(refs.map(async (ref) =>
    texts.find((t) => refTo.text(t.id!) === ref) ?? (ref.startsWith(refTo.example("")) ? db.examples.get(ref.slice(refTo.example("").length)) : undefined)
    // Uit de app zelf en niet uit een oefenopdracht: die kan een docent hebben aangepast
    ?? PRACTICE_TEXTS.find((_, i) => refTo.invented(i) === ref)));
  return found.flatMap((text) => text ? forBoard(text, names) : []);
}

/** Willekeurig, zodat de volgorde niets over de uitslag zegt */
export function shuffle<T>(list: T[]): T[] {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}
