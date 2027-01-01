// Het bord: wat de klas te zien krijgt. Alleen een lespunt, een vraag en teksten als A, B en C; nooit een naam, cijfer, rang of groep.
import { db, type Text } from "./db";
import { coverNames, coverNamesInHtml, knownNames } from "./known-names";

export type BoardText = Pick<Text, "content" | "contentHtml" | "pages">;

/** Blijft in dit tabblad staan, zodat verversen het bord niet wist. Bevat verwijzingen, geen teksten. */
export interface BoardChoice {
  from: string; // de pagina waar de docent het bord klaarzette
  point?: string;
  question?: string;
  assignmentId?: number;
  textIds: number[]; // in de volgorde op het bord
}

export const MAX_ON_BOARD = 3;
export const LETTERS = ["A", "B", "C"];

const KEY = "bord";

/** Zet het lege bord ertussen: daar komt uit wie het bord sluit of teruggaat */
export function openBoard(choice: BoardChoice, navigate: (path: string) => void) {
  sessionStorage.setItem(KEY, JSON.stringify(choice));
  navigate("/bord/leeg");
  navigate("/bord");
}

export function readBoard(): BoardChoice | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}

/** Alleen de inhoud, met bekende namen afgedekt */
export const forBoard = ({ content, contentHtml, pages }: BoardText, names: Set<string>): BoardText => ({
  content: coverNames(content, names),
  contentHtml: contentHtml && coverNamesInHtml(contentHtml, names),
  pages,
});

export async function loadBoardTexts({ assignmentId, textIds }: BoardChoice): Promise<BoardText[]> {
  if (!assignmentId || textIds.length === 0) return [];
  const texts = await db.texts.where("assignmentId").equals(assignmentId).toArray();
  const names = knownNames(texts, (await db.assignments.get(assignmentId))?.names);
  return textIds.flatMap((id) => texts.filter((t) => t.id === id)).map((t) => forBoard(t, names));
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
