// @vitest-environment jsdom
// Delen met een link, van docent naar collega en terug, tegen de echte dienst. Alle teksten en namen zijn verzonnen.
import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.hoisted(() => { import.meta.env.VITE_RELAY_URL = 'https://doorgeef.test'; });

import { db, type Judgement } from '../db';
import { importDataset } from '../exportImport';
import { getContent, newBox, putContent, RelayError, type Box } from '../relay';
import { addAnswer, finishRevoking, hasLink, incomingAnswers, openShared, revokeLinks, sendAnswer, sendsItself, shareLink } from '../share-link';
import { makeService } from './relay-service';

const DAY = 86_400_000;
const date = (i: number) => new Date(Date.now() - DAY + i * 60_000);
let service: ReturnType<typeof makeService>;
const add = (file: File, id: number) => importDataset(file, id).then(() => true);

// Twee browsers: elk een eigen database en localStorage
type Browser = { tables: Record<string, unknown[]>; local: Record<string, string> };
const empty = (): Browser => ({ tables: {}, local: {} });
async function swap(to: Browser): Promise<Browser> {
  const from: Browser = { tables: {}, local: { ...localStorage } };
  for (const t of db.tables) { from.tables[t.name] = await t.toArray(); await t.clear(); await t.bulkAdd((to.tables[t.name] ?? []) as never[]); }
  localStorage.clear();
  Object.entries(to.local).forEach(([k, v]) => localStorage.setItem(k, v));
  return from;
}
const vote = (assignmentId: number, a: number, b: number, rater: string, i: number, extra: Partial<Judgement> = {}): Judgement =>
  ({ assignmentId, textAId: a, textBId: b, winner: 'A', raterId: `rater-${rater.toLowerCase()}`, raterName: rater, createdAt: date(i), source: 'human', pairKey: `${a}-${b}`, ...extra });
const secretOf = (link: string) => link.split('#deel=')[1];

beforeEach(async () => {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  File.prototype.text ??= function (this: File) { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsText(this); }); };
  service = makeService();
  vi.stubGlobal('fetch', service.fetch);
  localStorage.clear();
  await Promise.all(db.tables.map(t => t.clear()));
  localStorage.setItem('raterName', 'Sam');
  await db.assignments.add({ id: 1, title: 'Verzonnen betoog', genre: 'Betoog', comparisonsPerText: 5, createdAt: date(0), updatedAt: date(0) });
  await db.texts.bulkAdd([1, 2, 3, 4].map(id => ({ id, assignmentId: 1, content: `Verzonnen tekst nummer ${id}`, originalFilename: `Fleur Verzonnenaam${id}.docx`, anonymizedName: `Tekst ${id}`, createdAt: date(id) })));
  await db.judgements.add(vote(1, 1, 2, 'Sam', 1));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

/** De collega opent de link en kiest; geeft de browser van de collega en het nummer van de opdracht daar */
async function colleague(link: string, pairs: [number, number][], extra: Partial<Judgement> = {}) {
  const teacher = await swap(empty());
  const { id } = await openShared(secretOf(link), () => {});
  localStorage.setItem(`raterName:${id}`, 'Robin');
  const ids = (await db.texts.where('assignmentId').equals(id).sortBy('anonymizedName')).map(t => t.id!);
  await db.judgements.bulkAdd(pairs.map(([a, b], i) => vote(id, ids[a - 1], ids[b - 1], 'Robin', 10 + i, extra)));
  return { teacher, id };
}
const ALL: [number, number][] = [[1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]];

it('brengt teksten naar de collega en oordelen met opmerkingen terug, en telt dubbel niet dubbel', async () => {
  const { link } = await shareLink(1, () => {});
  const { teacher, id } = await colleague(link, ALL, { commentA: 'Sterke opening' });
  expect(sendsItself(id)).toBe(true);
  expect((await db.texts.toArray()).every(t => t.originalFilename === '')).toBe(true);
  expect(await sendAnswer(id)).toBe('sent');
  const before = service.sent.length;
  expect(await sendAnswer(id)).toBe('sent'); // niets veranderd: geen verzoek
  expect(service.sent.length).toBe(before);

  await swap(teacher);
  const [answer] = await incomingAnswers(1);
  expect(answer).toMatchObject({ names: 'Robin', done: true, sameRater: false });
  expect(await db.judgements.count()).toBe(1); // nog niets veranderd
  await addAnswer(1, answer, file => add(file, 1));
  expect(await db.judgements.count()).toBe(7);
  expect((await db.judgements.where('raterId').equals('rater-robin').first())!.commentA).toBe('Sterke opening');
  expect(await incomingAnswers(1)).toEqual([]);
  await addAnswer(1, answer, file => add(file, 1));
  expect(await db.judgements.count()).toBe(7);
});

it('laat de dienst niets leesbaars zien, ook niet het geheim uit de link', async () => {
  const { link } = await shareLink(1, () => {});
  const { id } = await colleague(link, [[1, 2]], { commentA: 'Geheime opmerking' });
  await sendAnswer(id);
  const seen = JSON.stringify(service.sent);
  for (const word of ['Verzonnen', 'verzonnen', 'Fleur', 'Robin', 'Sam', 'Geheime', secretOf(link)]) expect(seen).not.toContain(word);
  const shared = JSON.stringify(await getContent(secretOf(link), () => {}));
  expect(shared).toContain('Verzonnen tekst nummer 1');
  expect(shared).not.toContain('Fleur'); // namen gaan ook versleuteld niet mee
});

it('zegt dat een collega nog bezig is, en houdt dezelfde link zolang er niets verandert', async () => {
  const first = await shareLink(1, () => {});
  await db.assignments.update(1, { together: true, updatedAt: new Date() });
  expect((await shareLink(1, () => {})).link).toBe(first.link);
  const { teacher, id } = await colleague(first.link, [[1, 2]]);
  await sendAnswer(id);
  await swap(teacher);
  expect((await incomingAnswers(1))[0]).toMatchObject({ done: false });
  await db.texts.add({ id: 9, assignmentId: 1, content: 'Later toegevoegd', originalFilename: 'x.docx', anonymizedName: 'Tekst 5', createdAt: date(9) });
  await db.assignments.update(1, { title: 'Andere titel' });
  expect((await shareLink(1, () => {})).link).not.toBe(first.link);
  const [late] = await incomingAnswers(1); // de eerste link blijft meedoen, ook met een andere titel en een tekst erbij
  await addAnswer(1, late, file => add(file, 1));
  expect(await db.judgements.count()).toBe(2);
});

it('weigert eindoordelen, een tijd in de toekomst en opmerkingen van een ander, en waarschuwt bij jouw naam', async () => {
  await db.texts.update(1, { remarks: [{ id: 'eigen', raterId: 'rater-sam', raterName: 'Sam', text: 'Van mij', at: 5 }] });
  const { link } = await shareLink(1, () => {});
  const { teacher, id } = await colleague(link, [[1, 2]], { isFinal: true });
  const [a, b, c] = (await db.texts.toArray()).map(t => t.id!);
  await db.judgements.add(vote(id, a, c, 'Robin', 20, { createdAt: new Date(Date.now() + 3 * DAY) }));
  await db.judgements.add(vote(id, b, c, 'Sam', 21));
  await db.texts.update(a, { remarks: [{ id: 'eigen', raterId: 'rater-robin', raterName: 'Robin', text: '', at: Date.now() }] });
  await sendAnswer(id);
  await swap(teacher);
  const [answer] = await incomingAnswers(1);
  expect(answer.fresh.map(j => j.raterName)).toEqual(['Sam']);
  expect(answer.sameRater).toBe(true);
  expect(answer.extras).toEqual([]);
});

it('neemt een losse opmerking van de collega mee, ook zonder oordeel', async () => {
  const { link } = await shareLink(1, () => {});
  const { teacher, id } = await colleague(link, []);
  const [text] = await db.texts.toArray();
  await db.texts.update(text.id!, { remarks: [{ id: 'nieuw', raterId: 'rater-robin', raterName: 'Robin', text: 'Mooi slot', at: Date.now() }] });
  expect(await sendAnswer(id)).toBe('sent');
  await swap(teacher);
  const [answer] = await incomingAnswers(1);
  await addAnswer(1, answer, file => add(file, 1));
  expect((await db.texts.get(1))!.remarks!.map(r => r.text)).toEqual(['Mooi slot']);
});

it('trekt in: de collega kan niet meer ophalen of terugsturen, en zonder internet gebeurt het later', async () => {
  const { link } = await shareLink(1, () => {});
  const { teacher, id } = await colleague(link, [[1, 2]]);
  const robin = await swap(teacher);
  service.state.down = true;
  expect(await revokeLinks(1)).toBe(false);
  expect(hasLink(1)).toBe(false);
  service.state.down = false;
  expect(await finishRevoking()).toBe(true);
  await swap(robin);
  expect(await sendAnswer(id)).toBe('gone');
  expect(sendsItself(id)).toBe(false); // dan komt "Stuur terug" weer in beeld
  await expect(getContent(secretOf(link), () => {})).rejects.toMatchObject({ status: 404 });
});

it('wacht zonder internet en stuurt later', async () => {
  const { link } = await shareLink(1, () => {});
  const { id } = await colleague(link, [[1, 2]]);
  service.state.down = true;
  expect(await sendAnswer(id)).toBe('waiting');
  service.state.down = false;
  expect(await sendAnswer(id)).toBe('sent');
});

it('wist na 30 dagen, en een half verstuurde doos na een uur', async () => {
  const box = newBox();
  const expires = await putContent(box, { a: 1 }, () => {});
  expect(Math.round((expires - Date.now()) / DAY)).toBe(30);
  const entry = [...service.objects].find(([k]) => k.startsWith('Doos/'))![1];
  expect(entry.alarm).toBe(expires);
  vi.useFakeTimers({ now: expires + 1, toFake: ['Date'] });
  await expect(getContent(box.secret, () => {})).rejects.toMatchObject({ status: 404 }); // ook als het alarm te laat is
  await entry.object.alarm();
  expect(entry.object.lees()).toBeUndefined();
});

it('houdt zich aan de grenzen en laat een ander niets beheren', async () => {
  const box = newBox();
  await putContent(box, { a: 1 }, () => {});
  const other: Box = { secret: box.secret, owner: newBox().owner };
  await expect(putContent(other, { b: 2 }, () => {})).rejects.toMatchObject({ status: 409 });
  const [address] = service.sent[0].path.split('/').slice(2);
  const ask = (method: string, path: string, proof: string, body?: string) => service.fetch(`https://doorgeef.test/v1/${address}${path}`, { method, body, headers: { Authorization: `Bearer ${proof}` } });
  expect((await ask('DELETE', '', other.owner)).status).toBe(403);
  expect((await ask('GET', '/antwoorden', 'fout')).status).toBe(403);
  expect((await ask('PUT', `/antwoord/${'a'.repeat(22)}?versie=1`, box.owner, 'x'.repeat(300_000))).status).toBe(413);
  expect((await ask('PUT', `/antwoord/${'a'.repeat(22)}?versie=5`, box.owner, 'x')).status).toBe(200);
  expect((await ask('PUT', `/antwoord/${'a'.repeat(22)}?versie=4`, box.owner, 'x')).status).toBe(409);
  const big = JSON.stringify({ stukken: 41, bytes: 41 * (1024 * 1024 + 28), lezen: 'a'.repeat(64), beheer: 'b'.repeat(64) });
  expect((await service.fetch(`https://doorgeef.test/v1/${'b'.repeat(22)}`, { method: 'POST', body: big })).status).toBe(413);
  const large = JSON.stringify({ stukken: 40, bytes: 40 * 1024 * 1024, lezen: 'a'.repeat(64), beheer: 'b'.repeat(64) });
  const made: number[] = [];
  for (let i = 0; i < 30; i++) made.push((await service.fetch(`https://doorgeef.test/v1/${String(i).padStart(22, 'c')}`, { method: 'POST', body: large })).status);
  expect(made.filter(s => s === 201).length).toBe(23); // 1000 MB per dag
  expect(made.at(-1)).toBe(507);
});

it('weigert veranderde stukken en een opdracht met verkeerde velden', async () => {
  const good = newBox();
  await putContent(good, { assignment: { title: {}, genre: '' }, texts: [] }, () => {});
  await expect(openShared(good.secret, () => {})).rejects.toThrow('Ongeldige');
  expect(await db.assignments.count()).toBe(1);
  const { object } = [...service.objects].find(([k]) => k.startsWith('Doos/'))![1];
  object.sql.exec('UPDATE stuk SET inhoud = ?', new Uint8Array(200).buffer);
  const failed = await getContent(good.secret, () => {}).catch(e => e);
  expect(failed).toBeTruthy();
  expect(failed).not.toBeInstanceOf(RelayError);
});

it('zet een link die op een eigen opdracht lijkt apart', async () => {
  const { link } = await shareLink(1, () => {});
  localStorage.clear(); // dezelfde teksten hier, maar niet uit deze link
  const { id } = await openShared(secretOf(link), () => {});
  expect(id).not.toBe(1);
  expect(await db.texts.where('assignmentId').equals(1).count()).toBe(4);
});
