// Foto's in de database, in een back-up en in een deelbestand. Alle gegevens zijn verzonnen; de "foto's" zijn losse bytes.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db, type Text } from '../db';
import { exportDataset, exportTextsOnly, importDataset } from '../exportImport';
import { boxesFor, isStorageFull, rotateBox, type Covers } from '../photos';
import { coverNames, knownNames } from '../known-names';
import { checkTexts } from '../preflight';
import { calculateBradleyTerry } from '../bradley-terry';
import { getEffectiveJudgements } from '../effective-judgements';
import { fileNameOf } from '../utils';

class NodeFileReader {
  onload?: (e: { target: { result: unknown } }) => void;
  onerror?: () => void;
  readAsText(file: Blob) { void file.text().then(result => this.onload?.({ target: { result } })); }
  readAsDataURL(file: Blob) {
    void file.arrayBuffer().then(b => this.onload?.({ target: { result: `data:${file.type};base64,${Buffer.from(b).toString('base64')}` } }));
  }
}

const photo = (...bytes: number[]) => new Blob([new Uint8Array([0xff, 0xd8, ...bytes])], { type: 'image/jpeg' });
const bytes = async (page: Blob) => [...new Uint8Array(await page.arrayBuffer())].slice(2);
const date = new Date(2025, 0, 1);
const assignment = { title: 'Verzonnen', genre: 'Betoog', createdAt: date, updatedAt: date };
const votes = [[0, 1, 'A'], [1, 2, 'A'], [2, 3, 'A'], [0, 2, 'A'], [1, 3, 'B'], [0, 3, 'EQUAL']] as const;

let blob: Blob;
beforeAll(() => {
  vi.stubGlobal('FileReader', NodeFileReader);
  vi.stubGlobal('document', { createElement: () => ({ click() {} }), body: { appendChild() {}, removeChild() {} } });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
  vi.spyOn(URL, 'createObjectURL').mockImplementation(b => { blob = b as Blob; return 'blob:x'; });
});
afterAll(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const textsOf = (id: number) => db.texts.where('assignmentId').equals(id).toArray();
const written = async (run: Promise<unknown>) => { await run; return JSON.parse(await blob.text()); };
const open = (data: object) => importDataset(new File([JSON.stringify(data)], 'x.json'));

async function make(title: string, pages: (i: number) => Blob[] | undefined, createdAt = date) {
  const id = await db.assignments.add({ ...assignment, title });
  const ids: number[] = [];
  for (let i = 0; i < 4; i++) {
    ids.push(await db.texts.add({ assignmentId: id, content: '', pages: pages(i), originalFilename: `foto${i}.jpg`, anonymizedName: `Tekst ${i + 1}`, createdAt }));
  }
  await db.judgements.bulkAdd(votes.map(([a, b, winner], i) => ({ assignmentId: id, textAId: ids[a], textBId: ids[b], winner, createdAt: new Date(2025, 0, 2, i) })));
  return id;
}

async function ranking(id: number) {
  const texts = await textsOf(id);
  const judgements = await db.judgements.where('assignmentId').equals(id).toArray();
  return calculateBradleyTerry(texts, getEffectiveJudgements(judgements), 0.1)
    .map(r => [texts.find(t => t.id === r.textId)!.anonymizedName, r.rank, r.grade, r.theta]);
}

describe('foto\'s bewaren en delen', () => {
  it('back-up en deelbestand nemen elk blad mee, in volgorde en met dezelfde uitslag', async () => {
    const id = await make('Bron', i => [photo(i), photo(i, 9)]);
    const backup = await written(exportDataset(id));
    backup.assignment.title = 'Hersteld';
    const restored = await open(backup);
    expect(restored.photosMissing).toBe(0);
    const pages = (await textsOf(restored.assignmentId)).map(t => t.pages!);
    expect(await Promise.all(pages.map(p => Promise.all(p.map(bytes))))).toEqual([0, 1, 2, 3].map(i => [[i], [i, 9]]));
    expect(await ranking(restored.assignmentId)).toEqual(await ranking(id));

    const shared = await written(exportTextsOnly(id));
    expect(shared.texts[2].pages).toHaveLength(2);
    // Zelfde uploadmoment: het teruggestuurde bestand komt bij dezelfde opdracht uit
    expect(await open(shared)).toMatchObject({ isNew: false, assignmentId: id, newTexts: 0 });
  });

  it('geeft dezelfde uitslag met en zonder foto\'s', async () => {
    expect(await ranking(await make('Met', i => [photo(i)]))).toEqual(await ranking(await make('Zonder', () => undefined)));
  });

  it('houdt twee klassen met dezelfde titel en bestandsnamen uit elkaar', async () => {
    const id = await make('Klas', i => [photo(i)]);
    const other = await written(exportTextsOnly(await make('Klas b', i => [photo(i, i)], new Date(2025, 5, 1))));
    other.assignment.title = 'Klas';
    const result = await open(other);
    expect(result).toMatchObject({ isNew: true, sameTitle: true, newTexts: 4 });
    expect(result.assignmentId).not.toBe(id);
  });

  it('meldt onleesbare foto\'s, bewaart de rest en vult ze aan uit een goed bestand', async () => {
    const good = await written(exportDataset(await make('Heel', i => [photo(i)])));
    good.assignment.title = 'Kapot';
    const broken = structuredClone(good);
    broken.texts[0].pages = [{}]; // zo schrijft een oudere versie van de app een foto weg
    broken.texts[1].pages = ['https://voorbeeld.invalid/x.jpg']; // nooit iets van buiten laden
    const result = await open(broken);
    expect(result).toMatchObject({ photosMissing: 2, newTexts: 4, newJudgements: votes.length });
    expect((await textsOf(result.assignmentId)).map(t => t.pages?.length)).toEqual([undefined, undefined, 1, 1]);
    expect(await open(good)).toMatchObject({ assignmentId: result.assignmentId, newTexts: 0, newJudgements: 0 });
    expect((await textsOf(result.assignmentId)).map(t => t.pages?.length)).toEqual([1, 1, 1, 1]);
  });

  it('laat bij een volle opslag niets half achter', async () => {
    const data = await written(exportDataset(await make('Vol bron', i => [photo(i)])));
    data.assignment.title = 'Vol';
    let count = 0;
    const full = () => { if (++count === 3) throw new DOMException('vol', 'QuotaExceededError'); };
    db.texts.hook('creating', full);
    const error = await open(data).catch(e => e);
    db.texts.hook('creating').unsubscribe(full);
    expect(isStorageFull(error)).toBe(true);
    expect(await db.assignments.where('title').equals('Vol').count()).toBe(0);
    expect((await open(data)).newTexts).toBe(4);
  });

  it('leest bladen die een oudere versie van de app als tekst bewaarde', async () => {
    const id = await db.texts.add({ assignmentId: 999, content: '', pages: ['data:image/jpeg;base64,/9gH', 'kapot'], originalFilename: 'a.jpg', anonymizedName: 'Tekst 1', createdAt: date } as unknown as Text);
    const { pages } = (await db.texts.get(id))!;
    expect(await Promise.all(pages!.map(bytes))).toEqual([[7]]);
  });

  it('laat een bestaande database ongewijzigd en zet er alleen de voorbeeldmap bij', async () => {
    await db.delete();
    const live = new Dexie('AssessmentDB'); // zoals hij nu bij docenten staat
    live.version(9).stores({
      assignments: '++id, title, createdAt', texts: '++id, assignmentId, anonymizedName',
      judgements: '++id, assignmentId, pairKey, textAId, textBId, raterId, supersedesJudgementId, createdAt',
      scores: '++id, assignmentId, textId, rank', previousFits: '++id, assignmentId, calculatedAt', assignmentMeta: 'assignmentId',
    });
    const row = { id: 1, assignmentId: 1, content: 'Verzonnen', originalFilename: 'a.docx', anonymizedName: 'Tekst 1', createdAt: date };
    await live.table('texts').add(row);
    live.close();
    await db.open();
    expect(db.verno).toBe(10);
    expect(await db.examples.count()).toBe(0);
    expect(await db.texts.get(1)).toEqual(row);
  });
});

describe('deelbestand zonder bestandsnamen', () => {
  const NAMES = ['Sam Nep', 'Kim Bedacht', 'Bo Fictief', 'Lux Gefingeerd'];
  const typed = async (title: string) => {
    const id = await make(title, () => undefined);
    for (const [i, t] of (await textsOf(id)).entries()) {
      await db.texts.update(t.id!, { originalFilename: `${NAMES[i]}.docx`, content: i === 0 ? 'Ik ben Sam, vriend van Kim.' : `Verzonnen tekst ${i}` });
    }
    return id;
  };
  // Zoals een collega: opent het bestand op een ander apparaat, kiest en stuurt terug
  const answer = async (shared: { assignment: object; texts: { id: number }[] }, title: string) => {
    const { assignmentId } = await open({ ...shared, assignment: { ...shared.assignment, title } });
    const ids = (await textsOf(assignmentId)).map(t => t.id!);
    await db.judgements.add({ assignmentId, textAId: ids[0], textBId: ids[1], winner: 'B', raterId: 'rater-collega', createdAt: new Date(2025, 2, 1) });
    const back = await written(exportDataset(assignmentId, { settings: false }));
    return { assignmentId, back: { ...back, assignment: { ...back.assignment, title: title.replace(' bij collega', '') } } };
  };

  it.each([['getypt', typed], ['foto', (title: string) => make(title, i => [photo(i)])]] as const)('%s: geen bestandsnaam mee, en terugsturen voegt samen', async (kind, create) => {
    const id = await create(`Deel ${kind}`);
    const before = await textsOf(id);
    const shared = await written(exportTextsOnly(id));
    expect(JSON.stringify(shared)).not.toMatch(/\.docx|foto\d|Nep|Bedacht|Fictief|Lux/);
    expect(shared.assignment.names).toEqual(kind === 'getypt' ? ['kim', 'sam'] : []);

    const { assignmentId, back } = await answer(shared, `Deel ${kind} bij collega`);
    const colleague = await db.assignments.get(assignmentId);
    expect(coverNames((await textsOf(assignmentId))[0].content, knownNames(await textsOf(assignmentId), colleague!.names)))
      .toBe(kind === 'getypt' ? 'Ik ben [naam], vriend van [naam].' : '');

    expect(await open(back)).toMatchObject({ isNew: false, assignmentId: id, newTexts: 0, newJudgements: 1 });
    expect(await textsOf(id)).toEqual(before); // ook de eigen bestandsnamen
    expect(await open(back)).toMatchObject({ assignmentId: id, newTexts: 0, newJudgements: 0 });
  });

  it('voegt een antwoord op een ouder deelbestand, met bestandsnamen, nog steeds samen', async () => {
    const id = await typed('Oud deel');
    const old = { ...(await written(exportDataset(id, { settings: false }))), judgements: [] };
    const { back } = await answer(old, 'Oud deel bij collega');
    expect(back.texts[0].originalFilename).toBe('Sam Nep.docx');
    expect(await open(back)).toMatchObject({ isNew: false, assignmentId: id, newTexts: 0, newJudgements: 1 });
  });

  it('krijgt de bestandsnamen terug uit de eigen back-up', async () => {
    const id = await typed('Terug');
    const [backup, shared] = [await written(exportDataset(id)), await written(exportTextsOnly(id))];
    for (const f of [backup, shared]) f.assignment.title = 'Terug elders';
    const { assignmentId } = await open(shared);
    expect((await textsOf(assignmentId)).map(t => t.originalFilename)).toEqual(['', '', '', '']);
    expect(await open(backup)).toMatchObject({ assignmentId, isNew: false, newTexts: 0 });
    expect((await textsOf(assignmentId)).map(t => t.originalFilename)).toEqual(NAMES.map(n => `${n}.docx`));
  });

  it.each([['getypt', typed], ['foto', (title: string) => make(title, i => [photo(i)])]] as const)('%s: legt een oordeel nooit bij een andere leerling', async (kind, create) => {
    // Gedeeld, daarna opnieuw gemaakt zonder de tweede leerling: Tekst 2 is nu iemand anders
    const title = `Opnieuw ${kind}`;
    const first = await create(title);
    const { back } = await answer(await written(exportTextsOnly(first)), `${title} bij collega`);
    const [a, , c, d] = await textsOf(first);
    await db.texts.where('assignmentId').equals(first).delete();
    await db.judgements.where('assignmentId').equals(first).delete();
    for (const [i, t] of [a, c, d].entries()) await db.texts.add({ ...t, id: undefined, anonymizedName: `Tekst ${i + 1}`, createdAt: i === 0 ? t.createdAt : new Date(2025, 8, 1) });
    const { assignmentId } = await open(back); // Tekst 1 is gelijk, dus dezelfde opdracht
    expect(assignmentId).toBe(first);
    const [vote] = await db.judgements.where('assignmentId').equals(assignmentId).toArray();
    const chosen = (await db.texts.get(vote.textBId))!;
    const content = async (t: Text) => t.content || JSON.stringify(await Promise.all(t.pages!.map(bytes)));
    expect(await content(chosen)).toBe(kind === 'getypt' ? 'Verzonnen tekst 1' : '[[1]]');
  });

  it('houdt twee klassen met hetzelfde voorbeeld als Tekst 1 uit elkaar', async () => {
    const a = await typed('Voorbeeld');
    const b = await typed('Voorbeeld b');
    for (const t of await textsOf(b)) await db.texts.update(t.id!, { createdAt: new Date(2025, 9, 1), originalFilename: `b ${t.originalFilename}` });
    const { back } = await answer(await written(exportTextsOnly(b)), 'Voorbeeld b bij collega');
    back.assignment.title = 'Voorbeeld';
    expect(await open(back)).toMatchObject({ isNew: true, sameTitle: true });
    expect(await textsOf(a)).toHaveLength(4);
  });

  it('voegt een antwoord samen als er een leerling met de hand bij kwam', async () => {
    const id = await make('Met de hand', () => undefined);
    for (const t of await textsOf(id)) await db.texts.update(t.id!, { originalFilename: 'Handmatig toegevoegd' });
    const shared = await written(exportTextsOnly(id));
    shared.texts.forEach((t: { createdAt: Date }) => { t.createdAt = new Date(2025, 10, 1); }); // apart ingevoerd bij de collega
    expect(await open(shared)).toMatchObject({ assignmentId: id, newTexts: 0 });
  });

  it('voegt een andere klas met dezelfde titel niet samen', async () => {
    const id = await make('Zelfde titel', i => [photo(i)]);
    const other = await written(exportTextsOnly(await make('Andere klas', i => [photo(i, 5)], new Date(2025, 7, 1))));
    other.assignment.title = 'Zelfde titel';
    const result = await open(other);
    expect(result).toMatchObject({ isNew: true, sameTitle: true });
    expect(result.assignmentId).not.toBe(id);
  });
});

describe('afdekken', () => {
  const page = photo(1);
  it('dekt standaard alleen de bovenste strook van het eerste blad af', () => {
    const covers: Covers = { stripOn: true, everySheet: false, strip: 0.12, own: new Map() };
    expect(boxesFor(covers, page, true)).toEqual([{ x: 0, y: 0, w: 1, h: 0.12 }]);
    expect(boxesFor(covers, page, false)).toEqual([]);
    expect(boxesFor({ ...covers, stripOn: false }, page, true)).toEqual([]);
    expect(boxesFor({ ...covers, everySheet: true }, page, false)).toEqual([{ x: 0, y: 0, w: 1, h: 0.12 }]);
    expect(boxesFor({ ...covers, everySheet: true, stripOn: false }, page, false)).toEqual([]);
    const box = { x: 0.1, y: 0.2, w: 0.3, h: 0.1 };
    expect(boxesFor({ ...covers, own: new Map([[page, { strip: 0, boxes: [box] }]]) }, page, true)).toEqual([box]);
  });

  it('draait een vak mee met het blad', () => {
    const box = { x: 0.1, y: 0.2, w: 0.3, h: 0.1 };
    const turned = rotateBox(box); // linksboven gaat naar rechtsboven
    expect(turned.x).toBeCloseTo(0.7);
    expect(turned).toMatchObject({ y: 0.1, w: 0.1, h: 0.3 });
    const back = [1, 2, 3].reduce(rotateBox, turned);
    expect([back.x, back.y, back.w, back.h].map(n => Number(n.toFixed(6)))).toEqual([0.1, 0.2, 0.3, 0.1]);
  });
});

it('keurt foto\'s goed zonder ze leeg of kort te noemen, en haalt de extensies uit de naam', () => {
  const text = Array.from({ length: 100 }, (_, i) => `woord${i}`).join(' ');
  expect(checkTexts([
    { name: 'a.jpg', parsed: { text: '', pages: [photo(1)] } }, { name: 'b.pdf', parsed: { text: '', pages: [photo(2)] } },
    { name: 'c.docx', parsed: { text } }, { name: 'd.png', parsed: null },
  ])).toEqual([{ index: 3, kind: 'unreadable' }]);
  expect(fileNameOf({ originalFilename: 'Sam 1.jpg, Sam 2.JPG', anonymizedName: 'Tekst 1' })).toBe('Sam 1, Sam 2');
  expect(fileNameOf({ originalFilename: 'versie 1.docx', anonymizedName: 'Tekst 1' })).toBe('versie 1');
});
