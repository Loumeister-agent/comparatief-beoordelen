// "Deel met collega" met een link. De docent bewaart de sleutels van de link, de collega onthoudt waar de oordelen heen gaan.
// Beide staan alleen in localStorage: ze horen in geen back-up of deelbestand.
import { choicesFile, findTargets, isLabel, isPast, isRaterId, marksOf, type Choice, type ChoicesTarget } from "./choices-link";
import { db, type RevisionChoice, type TextRemark } from "./db";
import { datasetToShare, type DatasetExport } from "./exportImport";
import { fromDataUrl } from "./photos";
import { currentName, raterIdFor } from "./rater-id";
import { getReceived, toSendBack } from "./received";
import { getAnswer, getContent, listAnswers, newBox, putAnswer, putContent, randomCode, RELAY_URL, RelayError, removeBox, sha256, type Box } from "./relay";
import { ownRoundDone } from "./remarks";
import { addChoices, readRevision } from "./revision";
import { APP_URL, openDataset } from "./shared-file";
import { mergeRemarks, readRemarks } from "./text-remarks";

export const canShareLink = () => !!RELAY_URL;

const DAY = 86_400_000;
const read = <T>(key: string): T | undefined => JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined;
const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

// ─── De docent ───

export interface SharedBox extends Box {
  expires: number; // 0: nog niet helemaal verstuurd
  digest: string; // van de gedeelde inhoud: is er niets veranderd, dan blijft het dezelfde link
  seen: Record<string, number>; // per collega de laatst toegevoegde versie
}

const boxesKey = (assignmentId: number) => `deellink-${assignmentId}`;
const LEFTOVER = "deellink-weg"; // ingetrokken, maar het doorgeefpunt weet het nog niet
const boxesOf = (assignmentId: number) => read<SharedBox[]>(boxesKey(assignmentId)) ?? [];
const saveBoxes = (assignmentId: number, boxes: SharedBox[]) =>
  boxes.length ? write(boxesKey(assignmentId), boxes) : localStorage.removeItem(boxesKey(assignmentId));
const openBoxes = (assignmentId: number) => boxesOf(assignmentId).filter((b) => b.expires > Date.now());

export const hasLink = (assignmentId: number) => openBoxes(assignmentId).length > 0;

const PREFIX = "#deel=";
const linkTo = (secret: string) => `${import.meta.env.DEV ? `${window.location.origin}${import.meta.env.BASE_URL}` : APP_URL}${PREFIX}${secret}`;
/** null: geen deellink */
export const secretFrom = (hash: string) => /^#deel=([\w-]{43})$/.exec(hash)?.[1] ?? null;
export const isShareHash = (hash: string) => hash.startsWith(PREFIX);

/** Geeft de link; een bestaande als er sindsdien niets aan de opdracht is veranderd */
export async function shareLink(assignmentId: number, onProgress: (part: number) => void): Promise<{ link: string; expires: number }> {
  const { assignment, ...data } = await datasetToShare(assignmentId);
  // Op volgorde: na de eerste keer delen staan dezelfde velden anders in de database
  const fields = Object.entries({ ...assignment, updatedAt: undefined }).sort(([a], [b]) => a < b ? -1 : 1);
  const content = { ...data, assignment: Object.fromEntries(fields) };
  const digest = await sha256(JSON.stringify(content));
  const same = openBoxes(assignmentId).find((b) => b.digest === digest && b.expires > Date.now() + 3 * DAY);
  if (same) return { link: linkTo(same.secret), expires: same.expires };

  // Vooraf bewaren: sluit de pagina halverwege, dan is de link nog in te trekken
  const box: SharedBox = { ...newBox(), expires: 0, digest, seen: {} };
  saveBoxes(assignmentId, [...boxesOf(assignmentId), box]);
  const others = () => boxesOf(assignmentId).filter((b) => b.secret !== box.secret);
  try {
    const expires = await putContent(box, content, onProgress);
    saveBoxes(assignmentId, [...others(), { ...box, expires }]);
    return { link: linkTo(box.secret), expires };
  } catch (error) {
    saveBoxes(assignmentId, others());
    await forget([box]);
    throw error;
  }
}

/** Trekt alle links van deze opdracht in. Lukt dat nu niet, dan probeert de app het later opnieuw. Geeft terug of het lukte. */
export async function revokeLinks(assignmentId: number): Promise<boolean> {
  const boxes = boxesOf(assignmentId);
  saveBoxes(assignmentId, []);
  return forget(boxes);
}

async function forget(boxes: Box[]): Promise<boolean> {
  const todo = [...read<Box[]>(LEFTOVER) ?? [], ...boxes];
  if (todo.length === 0) return true;
  write(LEFTOVER, todo); // eerst, want een pagina die sluit maakt dit niet af
  const left: Box[] = [];
  for (const { secret, owner } of todo) await removeBox({ secret, owner }).catch(() => left.push({ secret, owner }));
  if (left.length) write(LEFTOVER, left);
  else localStorage.removeItem(LEFTOVER);
  return left.length === 0;
}
/** Bij het openen van de app */
export const finishRevoking = () => canShareLink() ? forget([]) : Promise.resolve(true);

interface Extra { textId: number; remarks: TextRemark[]; choices: RevisionChoice[] }

export interface Answer extends ChoicesTarget {
  slot: string;
  version: number;
  secret: string;
  names: string;
  done: boolean; // de ronde van de collega is klaar
  sameRater: boolean; // onder jouw naam, of onder een naam die al van een andere collega is
  extras: Extra[]; // teksten met een losse opmerking of een keuze tussen oud en nieuw
}

// Binnengehaalde antwoorden, zodat een volgende keer kijken niet alles opnieuw ophaalt
const fetched = new Map<string, unknown>();

/** Wat collega's terugstuurden en hier nog niet staat. Er verandert niets tot de docent het toevoegt. */
export async function incomingAnswers(assignmentId: number): Promise<Answer[]> {
  const found: Answer[] = [];
  for (const box of openBoxes(assignmentId)) {
    const list = await listAnswers(box).catch((error) => {
      if (error instanceof RelayError) return []; // geen verbinding of verlopen: een volgende keer
      throw error;
    });
    for (const { vak, versie } of list) {
      if (versie <= (box.seen[vak] ?? 0)) continue;
      const key = `${vak}/${versie}`;
      try {
        if (!fetched.has(key)) fetched.set(key, await getAnswer(box, vak, versie));
        const answer = await readAnswer(assignmentId, fetched.get(key));
        if (answer && (answer.fresh.length || answer.extras.length)) found.push({ ...answer, slot: vak, version: versie, secret: box.secret });
      } catch (error) {
        console.error("Answer error:", error); // een kapot antwoord houdt de andere niet tegen
      }
    }
  }
  return found;
}

/** Voegt het antwoord toe. De oordelen gaan langs dezelfde weg als een teruggestuurd bestand, dus dubbel telt niet dubbel. */
export async function addAnswer(assignmentId: number, { secret, slot, version, extras, ...target }: Answer, addJudgements: (file: File) => Promise<boolean | void>) {
  if (target.fresh.length && !await addJudgements(choicesFile(target))) return;
  await db.transaction("rw", db.texts, async () => {
    for (const { textId, remarks, choices } of extras) {
      const text = await db.texts.get(textId);
      if (text) await db.texts.update(textId, {
        remarks: mergeRemarks(text.remarks, remarks), ...(text.revision && { revision: { ...text.revision, choices: addChoices(text.revision.choices, choices) } }),
      });
    }
  });
  saveBoxes(assignmentId, boxesOf(assignmentId).map((b) => b.secret === secret ? { ...b, seen: { ...b.seen, [slot]: version } } : b));
}

// ─── Het antwoord: alleen keuzes en opmerkingen, per tekst een kenmerk zoals in de terugstuurlink ───

interface AnswerFile {
  done: boolean;
  choices: (Omit<Choice, "createdAt"> & { at: number })[];
  remarks: [string, TextRemark][];
  revisions: [string, number, RevisionChoice][]; // tekst, welke nieuwe versie, keuze
}

async function makeAnswer(assignmentId: number): Promise<AnswerFile> {
  const assignment = (await db.assignments.get(assignmentId))!;
  const { texts, judgements } = await toSendBack(assignmentId);
  const marks = await marksOf(texts, assignment.linkKey);
  const markOf = new Map(texts.map((t, i) => [t.id!, marks[i]]));
  const own = raterIdFor(currentName(assignmentId));
  const all = await db.judgements.where("assignmentId").equals(assignmentId).toArray();
  return {
    done: judgements.length > 0 && ownRoundDone(assignment, await db.texts.where("assignmentId").equals(assignmentId).toArray(), all, own, true),
    choices: judgements.filter((j) => !j.isFinal).map(({ textAId, textBId, winner, raterId, raterName, comment, commentA, commentB, createdAt }) =>
      ({ a: markOf.get(textAId)!, b: markOf.get(textBId)!, winner, raterId, raterName, comment, commentA, commentB, at: createdAt.getTime() })),
    remarks: texts.flatMap((t, i) => (t.remarks ?? []).filter((r) => r.raterId === own).map((r): [string, TextRemark] => [marks[i], r])),
    revisions: texts.flatMap((t, i) => (t.revision?.choices ?? []).map((c): [string, number, RevisionChoice] => [marks[i], t.revision!.at, c])),
  };
}

const MAX_COMMENT = 5000;
const commentOf = (s: unknown) => typeof s === "string" && s ? s.slice(0, MAX_COMMENT) : undefined;
const listOf = (value: unknown): unknown[] => Array.isArray(value) ? value.slice(0, 10_000) : [];

/** Van buiten: wie de link heeft, kan alles insturen. Alleen keuzes en opmerkingen van een ander komen erdoor, op de eigen teksten. */
async function readAnswer(assignmentId: number, value: unknown): Promise<Omit<Answer, "slot" | "version" | "secret"> | null> {
  const file = value as Partial<AnswerFile> | null;
  const assignment = await db.assignments.get(assignmentId);
  if (!file || !assignment) return null;
  const choices = (listOf(file.choices) as Partial<AnswerFile["choices"][number]>[]).flatMap((c): Choice[] => {
    const valid = c && typeof c.a === "string" && typeof c.b === "string" && c.a !== c.b && ["A", "B", "EQUAL"].includes(c.winner!) &&
      isRaterId(c.raterId) && isLabel(c.raterName) && Number.isSafeInteger(c.at) && c.at! > 0 && isPast(c.at!);
    if (!valid) return [];
    const { a, b, winner, raterId, raterName } = c as Choice;
    return [{ a, b, winner, raterId, raterName, comment: commentOf(c.comment), commentA: commentOf(c.commentA), commentB: commentOf(c.commentB), createdAt: new Date(c.at!) }];
  });
  const [target] = choices.length ? await findTargets(choices, [assignment]) : [];
  const own = await db.texts.where("assignmentId").equals(assignmentId).toArray();
  const marks = await marksOf(own, assignment.linkKey);
  const me = raterIdFor(currentName(assignmentId));
  const extras = own.flatMap((text, i): Extra[] => {
    const mine = (list: unknown) => (listOf(list) as unknown[][]).filter((r) => Array.isArray(r) && r[0] === marks[i]);
    // Een opmerking van jezelf of van een andere collega blijft van wie ze is
    const remarks = readRemarks(mine(file.remarks).map((r) => r[1])).filter((r) => r.raterId !== me && isRaterId(r.raterId) && isPast(r.at) &&
      r.text.length <= MAX_COMMENT && (text.remarks?.find((k) => k.id === r.id)?.raterId ?? r.raterId) === r.raterId);
    const picked = mine(file.revisions).filter((r) => r[1] === text.revision?.at).map((r) => r[2]);
    const choices = readRevision({ content: "-", at: 0, choices: picked })!.choices.filter((c) => c.raterId !== me && isRaterId(c.raterId) && isPast(c.at));
    const changed = JSON.stringify(mergeRemarks(text.remarks, remarks)) !== JSON.stringify(text.remarks ?? []) ||
      (!!text.revision && JSON.stringify(addChoices(text.revision.choices, choices)) !== JSON.stringify(text.revision.choices));
    return changed ? [{ textId: text.id!, remarks, choices }] : [];
  });
  const judgements = target?.judgements ?? [];
  const ids = new Set(judgements.map((j) => j.raterId));
  const known = (await db.judgements.where("assignmentId").equals(assignmentId).toArray()).filter((j) => ids.has(j.raterId));
  const fresh = target?.fresh ?? [];
  return {
    assignment, texts: own, judgements, fresh, extras, missing: target?.missing ?? 0,
    names: [...new Set([...judgements, ...extras.flatMap((e) => [...e.remarks, ...e.choices])].map((x) => x.raterName).filter(Boolean))].join(" en ") || "Je collega",
    done: file.done === true,
    // Dezelfde collega stuurt eerdere oordelen opnieuw mee; ontbreken die, dan is het een ander met dezelfde naam
    sameRater: ids.has(me) || (known.length > 0 && fresh.length === judgements.length),
  };
}

// ─── De collega ───

interface Reply { secret: string; slot: string; version: number; sent?: string; gone?: boolean }
const replyKey = (assignmentId: number) => `antwoord-${assignmentId}`;
export type ReplyState = "sent" | "waiting" | "gone"; // gone: ingetrokken of verlopen

export const viaLink = (assignmentId: number) => localStorage.getItem(replyKey(assignmentId)) !== null;
/** Zelf terugsturen is alleen nodig zonder werkende link */
export const sendsItself = (assignmentId: number) => viaLink(assignmentId) && !read<Reply>(replyKey(assignmentId))!.gone;

/** Stuurt de oordelen als er iets veranderd is. Eén tabblad tegelijk, en wat er dan in de database staat. */
export async function sendAnswer(assignmentId: number): Promise<ReplyState> {
  const send = async (): Promise<ReplyState> => {
    const reply = read<Reply>(replyKey(assignmentId));
    if (!reply || reply.gone) return "gone";
    const answer = await makeAnswer(assignmentId);
    const digest = await sha256(JSON.stringify(answer));
    const empty = !answer.choices.length && !answer.remarks.length && !answer.revisions.length;
    if (reply.sent === digest || (empty && !reply.sent)) return "sent";
    const version = Math.max(reply.version + 1, Date.now());
    write(replyKey(assignmentId), { ...reply, version });
    try {
      await putAnswer(reply.secret, reply.slot, version, answer);
      write(replyKey(assignmentId), { ...reply, version, sent: digest });
      return "sent";
    } catch (error) {
      if (!(error instanceof RelayError)) throw error;
      const gone = error.status === 404;
      if (gone) write(replyKey(assignmentId), { ...reply, version, gone });
      return gone ? "gone" : "waiting";
    }
  };
  return navigator.locks ? navigator.locks.request(replyKey(assignmentId), send) : send();
}

/** Bij het openen van de app: wat nog niet weg was */
export async function sendWaiting() {
  for (const id of await db.assignments.toCollection().primaryKeys()) if (sendsItself(id as number)) await sendAnswer(id as number);
}

export const forgetReply = (assignmentId: number) => localStorage.removeItem(replyKey(assignmentId));

/** Opent een gedeelde opdracht. own: de docent opende de eigen link. */
export async function openShared(secret: string, onProgress: (part: number) => void): Promise<{ id: number; own?: boolean }> {
  for (const id of (await db.assignments.toCollection().primaryKeys()) as number[]) {
    if (boxesOf(id).some((b) => b.secret === secret)) return { id, own: true };
    if (read<Reply>(replyKey(id))?.secret === secret) return { id };
  }
  const data = readShared(await getContent(secret, onProgress));
  // Alleen samenvoegen met wat uit dezelfde browser kwam: wie één tekst kent, zou anders een andere opdracht kunnen veranderen
  const before = new Set<number>();
  for (const id of (await db.assignments.toCollection().primaryKeys()) as number[]) {
    const from = (await getReceived(id))?.from;
    if (from && from === data.sharedFrom) before.add(id);
  }
  const { compareId } = await openDataset(new File([JSON.stringify(data)], "gedeeld.json"), undefined, (id) => before.has(id));
  if (!compareId) throw new Error("Geen gedeelde opdracht");
  write(replyKey(compareId), { secret, slot: randomCode(16), version: 0 } satisfies Reply);
  return { id: compareId };
}

/** Van buiten: alleen velden die hier horen, van de goede soort. Anders kan één verkeerde waarde het startscherm stukmaken. */
function readShared(value: unknown): DatasetExport {
  const { assignment: a, texts, sharedBy, sharedFrom } = (value ?? {}) as Partial<DatasetExport>;
  const text = (v: unknown, max: number) => {
    if (typeof v !== "string" || v.length > max) throw new Error("Ongeldige gedeelde opdracht");
    return v;
  };
  const maybe = (v: unknown, max: number) => v === undefined || v === null ? undefined : text(v, max);
  const day = (v: unknown) => {
    const date = new Date(text(v, 40));
    if (Number.isNaN(+date)) throw new Error("Ongeldige datum");
    return date;
  };
  if (!a || !Array.isArray(texts) || texts.length < 2 || texts.length > 200) throw new Error("Ongeldige gedeelde opdracht");
  const pagesOf = (v: unknown) => listOf(v).slice(0, 30).filter((p): p is string => fromDataUrl(p) !== null);
  return {
    assignment: {
      title: text(a.title, 300), genre: text(a.genre, 300), leerdoel: maybe(a.leerdoel, 5000), linkKey: maybe(a.linkKey, 100), together: true,
      names: listOf(a.names).filter(isLabel), comparisonsPerText: Number.isInteger(a.comparisonsPerText) ? a.comparisonsPerText : undefined,
      createdAt: day(a.createdAt), updatedAt: new Date(),
    },
    texts: texts.map((t, i) => {
      const revision = t.revision && readRevision(t.revision);
      return {
        id: i + 1, assignmentId: 1, content: text(t.content, 200_000), contentHtml: maybe(t.contentHtml, 1_000_000),
        originalFilename: text(t.originalFilename, 300), anonymizedName: text(t.anonymizedName, 300), createdAt: day(t.createdAt),
        ...(t.pages && { pages: pagesOf(t.pages) }),
        ...(t.remarks && { remarks: readRemarks(t.remarks) }),
        ...(revision && { revision: { content: revision.content, contentHtml: revision.contentHtml, at: revision.at, choices: [], pages: pagesOf(t.revision!.pages) } }),
      };
    }),
    judgements: [],
    sharedBy: isLabel(sharedBy) ? sharedBy : undefined,
    sharedFrom: isLabel(sharedFrom) ? sharedFrom : undefined,
  };
}
