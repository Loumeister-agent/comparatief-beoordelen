// Het bord: wat de klas te zien krijgt. Alleen een lespunt, een vraag en teksten als A, B en C; nooit een naam, cijfer, rang of groep.
import { db, type Text } from "./db";
import { coverNames, coverStudents, knownNames } from "./known-names";

export type BoardText = Pick<Text, "content" | "contentHtml" | "pages">;

/** Blijft in dit tabblad staan, zodat verversen het bord niet wist. Bevat verwijzingen, geen teksten. */
export interface BoardChoice {
  from: string; // de pagina waar de docent het bord klaarzette
  point?: string;
  question?: string;
  assignmentId?: number;
  texts: string[]; // in de volgorde op het bord: refTo.text of refTo.example
  open?: boolean; // het bord stond net aan: de voorbereiding begint dan met een leeg scherm
}

export const MAX_ON_BOARD = 3;
export const LETTERS = ["A", "B", "C"];

export const refTo = { text: (id: number) => `tekst:${id}`, example: (key: string) => `voorbeeld:${key}` };

const KEY = "bord";

const save = (choice: BoardChoice) => sessionStorage.setItem(KEY, JSON.stringify(choice));

export function openBoard(choice: BoardChoice, navigate: (path: string) => void) {
  save({ ...choice, open: true });
  navigate("/bord");
}

/** De docent heeft de beamer uitgezet */
export function leaveBoard() {
  const choice = readBoard();
  if (choice) save({ ...choice, open: false });
}

export function readBoard(): BoardChoice | null {
  try {
    const choice = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return Array.isArray(choice?.texts) ? choice : null;
  } catch {
    return null;
  }
}

/** all: elk woord uit de bestandsnamen en de namenlijst; words: wat in de teksten ook een gewoon woord is, zoals noor of school */
export interface BoardNames { all: Set<string>; words: Set<string> }

/** Een voorbeeld is bij het bewaren al afgedekt */
const NO_NAMES: BoardNames = { all: new Set(), words: new Set() };

export function boardNames(texts: Text[], shared?: string[]): BoardNames {
  const sure = knownNames(texts, shared);
  const all = knownNames(texts.map((t) => ({ ...t, content: "" })), shared);
  return { all, words: new Set([...all].filter((name) => !sure.has(name))) };
}

/** Voor het lespunt en de vraag */
export const coverOnBoard = (text: string, { all, words }: BoardNames) => coverStudents(text, all, "", words);

/**
 * Alleen de inhoud, strenger afgedekt dan bij het vergelijken: ook "groetjes noor", want de klas kijkt mee.
 * Zonder links en omschrijvingen: daar kan een mailadres in staan, en een klik zou het bord verlaten.
 */
export function forBoard({ content, contentHtml, pages }: BoardText, { all, words }: BoardNames = NO_NAMES): BoardText {
  const cover = (text: string) => coverNames(text, all, true, words);
  if (!contentHtml) return { content: cover(content), pages };
  const { body } = new DOMParser().parseFromString(contentHtml, "text/html");
  for (const el of body.querySelectorAll("*")) for (const name of ["href", "alt", "title"]) el.removeAttribute(name);
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) (walker.currentNode as CharacterData).data = cover((walker.currentNode as CharacterData).data);
  return { content: cover(content), contentHtml: body.innerHTML, pages };
}

export async function loadBoardTexts({ assignmentId, texts: refs }: BoardChoice): Promise<BoardText[]> {
  const found = new Map<string, BoardText>();
  if (assignmentId) {
    const texts = await db.texts.where("assignmentId").equals(assignmentId).toArray();
    const names = boardNames(texts, (await db.assignments.get(assignmentId))?.names);
    for (const t of texts) if (refs.includes(refTo.text(t.id!))) found.set(refTo.text(t.id!), forBoard(t, names));
  }
  for (const e of await db.examples.toArray()) found.set(refTo.example(e.key), forBoard(e));
  return refs.flatMap((ref) => found.get(ref) ?? []);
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
