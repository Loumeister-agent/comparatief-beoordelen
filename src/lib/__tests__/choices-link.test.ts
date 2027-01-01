// Oordelen terugsturen als link. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { choicesFile, codeFrom, findTargets, makeChoicesLink, readChoices } from '../choices-link';
import { db, type Judgement } from '../db';
import { exportTextsOnly, importDataset } from '../exportImport';
import { openDataset } from '../shared-file';

class NodeFileReader {
  onload?: (e: { target: { result: unknown } }) => void;
  readAsText(file: File) { void file.text().then(result => this.onload?.({ target: { result } })); }
}
globalThis.FileReader = NodeFileReader as unknown as typeof FileReader;
const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k),
});
vi.stubGlobal('location', { origin: 'https://voorbeeld.test' });

const day = (i: number) => new Date(2026, 0, 5, 9, 0, i * 97, 123);
const content = (i: number) => `Verzonnen tekst ${i} over Fenna`;
type Vote = [a: number, b: number, winner: Judgement['winner'], extra?: Partial<Judgement>];

/** Zet een opdracht neer; offset geeft andere ids, zoals in de browser van een collega */
async function setup(offset: number, votes: Vote[], rater = 'Robin', { n = 4, title = 'Betoog 4V', from = 0, ...extra } = {} as { n?: number; title?: string; from?: number; paper?: boolean }) {
  const id = await db.assignments.add({ id: offset, title, genre: 'Betoog', createdAt: day(0), updatedAt: day(0), linkKey: 'verzonnen sleutel' });
  await db.texts.bulkAdd(Array.from({ length: n }, (_, i) => ({
    id: offset + i + 1, assignmentId: id, content: extra.paper ? '' : content(i), originalFilename: offset === 100 ? `fenna${i}.docx` : '', anonymizedName: `Fenna ${i}`, createdAt: day(i),
  })));
  await db.judgements.bulkAdd(votes.map(([a, b, winner, more], i) => ({
    assignmentId: id, textAId: offset + a, textBId: offset + b, winner, raterId: `rater-${rater.toLowerCase()}`, raterName: rater, createdAt: day(1000 + from + i), ...more,
  })));
  return id;
}
const VOTES: Vote[] = [[1, 2, 'A'], [3, 2, 'B'], [4, 1, 'EQUAL']];
const wipe = () => Promise.all(db.tables.map(t => t.clear()));
const made = async (id: number) => await makeChoicesLink(id) as { link: string; names: string[] };
const codeOf = (link: string) => codeFrom(new URL(link).hash)!;
/** De link van een collega, daarna een lege database voor de ontvanger */
async function linkFrom(...args: Parameters<typeof setup>) {
  const code = codeOf((await made(await setup(...args))).link);
  await wipe();
  return code;
}
const targetsOf = async (code: string) => findTargets(await readChoices(code) as never);
async function open(code: string) {
  const [target] = await targetsOf(code);
  return (await openDataset(choicesFile(target), target.assignment.id)).result;
}

beforeEach(async () => { store.clear(); await wipe(); });

describe('oordelen als link', () => {
  it('voegt toe bij de juiste teksten, ook met andere ids, en laat eigen oordelen staan', async () => {
    const code = await linkFrom(500, VOTES, 'Zoë-María');
    await setup(100, [[1, 2, 'B', { commentA: 'mijn opmerking' }]], 'Sam');
    const mine = await db.judgements.toArray();
    const textsBefore = await db.texts.toArray();

    expect(await open(code)).toMatchObject({ newJudgements: 3, newTexts: 0, isNew: false, assignmentId: 100, notCounted: 0, sameName: { pairs: 0 } });
    const all = await db.judgements.toArray();
    expect(all.slice(0, 1)).toEqual(mine);
    expect(all.slice(1).map(j => [j.textAId, j.textBId, j.winner, j.raterName, j.createdAt.getTime(), j.pairKey])).toEqual([
      [101, 102, 'A', 'Zoë-María', day(1000).getTime(), '101-102'],
      [103, 102, 'B', 'Zoë-María', day(1001).getTime(), '102-103'],
      [104, 101, 'EQUAL', 'Zoë-María', day(1002).getTime(), '101-104'],
    ]);
    expect(await db.texts.toArray()).toEqual(textsBefore);
    expect(await db.assignments.count()).toBe(1);
  });

  it('verandert niets bij dubbel openen, en voegt bij een volgende link alleen het nieuwe toe', async () => {
    const code = await linkFrom(500, VOTES);
    const later = await linkFrom(500, [...VOTES, [1, 2, 'B'], [3, 4, 'A']]); // herzien en een nieuw paar
    await setup(100, [], 'Sam');
    await open(code);
    const once = await db.judgements.toArray();
    expect((await targetsOf(code))[0].fresh).toEqual([]);
    expect(await open(code)).toMatchObject({ newJudgements: 0 });
    expect(await db.judgements.toArray()).toEqual(once);
    // Dezelfde docent die iets herzag: geen waarschuwing over twee docenten met dezelfde naam
    expect(await open(later)).toMatchObject({ newJudgements: 2, sameName: { pairs: 0 } });
    expect(await db.judgements.count()).toBe(5);
  });

  it('telt link en bestand samen één keer, en haalt opmerkingen alsnog uit het bestand', async () => {
    const withComment: Vote[] = [[1, 2, 'A', { commentB: 'sterk slot' }], VOTES[1], VOTES[2]];
    const id = await setup(500, withComment);
    const code = codeOf((await made(id)).link);
    const file = new File([JSON.stringify({ assignment: await db.assignments.get(id), texts: await db.texts.toArray(), judgements: await db.judgements.toArray() })], 'x.json');
    await wipe();
    await setup(100, [], 'Sam');
    await open(code);
    expect(await importDataset(file)).toMatchObject({ newJudgements: 0, newTexts: 0, newComments: 1, assignmentId: 100 });
    expect((await db.judgements.toArray()).map(j => j.commentB)).toEqual(['sterk slot', undefined, undefined]);
    // Een opmerking die er al staat, wordt nooit vervangen
    await db.judgements.toCollection().modify(j => { if (j.commentB) j.commentB = 'eigen versie'; });
    expect(await importDataset(file)).toMatchObject({ newComments: 0 });
    expect((await db.judgements.toArray())[0].commentB).toBe('eigen versie');
    expect(await open(code)).toMatchObject({ newJudgements: 0 });
    expect((await db.judgements.toArray())[0].commentB).toBe('eigen versie');
  });

  it('bevat geen teksten, titel, bestandsnamen, namen van leerlingen of opmerkingen', async () => {
    const code = await linkFrom(100, [[1, 2, 'A', { commentA: 'Fenna schrijft goed' }]]);
    const [, , marks, raters, ...rest] = code.split('.');
    expect(marks).toMatch(/^[0-9a-f]{32}$/);
    expect(atob(raters)).toBe('[["rater-robin","Robin"]]');
    expect(rest.join()).toMatch(/^[0-9a-z]+,[0-9a-z]+$/);
  });

  it('herkent een andere opdracht, ook met dezelfde titel', async () => {
    const code = await linkFrom(500, VOTES);
    await setup(100, [], 'Sam');
    await db.texts.toCollection().modify(t => { t.createdAt = day(5000); }); // dezelfde bestanden opnieuw toegevoegd
    expect(await targetsOf(code)).toEqual([]);
  });

  it('past ook als er intussen teksten bij kwamen of weg zijn', async () => {
    const code = await linkFrom(500, VOTES);
    await setup(100, [], 'Sam', { n: 6 });
    await db.texts.delete(104);
    const [target] = await targetsOf(code);
    expect([target.fresh.length, target.missing]).toEqual([2, 1]);
    expect(await open(code)).toMatchObject({ newJudgements: 2, newTexts: 0 });
    expect(await db.texts.count()).toBe(5);
  });

  it('voegt alleen toe aan de gekozen opdracht als dezelfde teksten er twee keer staan', async () => {
    const code = await linkFrom(500, VOTES);
    await setup(100, [], 'Sam');
    await setup(200, [], 'Sam');
    const targets = await targetsOf(code);
    expect(targets.map(t => t.assignment.id)).toEqual([100, 200]);
    await openDataset(choicesFile(targets[1]), 200);
    expect((await db.judgements.toArray()).map(j => j.assignmentId)).toEqual([200, 200, 200]);
    await db.assignments.delete(200);
    await expect(openDataset(choicesFile(targets[1]), 200)).rejects.toThrow('gewijzigd of verwijderd');
    expect(await db.assignments.count()).toBe(1);
  });

  it('werkt met teksten op papier', async () => {
    const code = await linkFrom(500, VOTES, 'Robin', { paper: true });
    await setup(100, [], 'Sam', { paper: true });
    expect(await open(code)).toMatchObject({ newJudgements: 3 });
  });

  it('koppelt papier met hetzelfde uploadmoment nooit aan een ander, ook als ieder een andere leerling verwijderde', async () => {
    const sameMoment = () => db.texts.toCollection().modify(t => { t.createdAt = day(0); });
    const id = await setup(500, [[1, 2, 'A'], [2, 4, 'A']], 'Robin', { paper: true });
    await sameMoment();
    await db.texts.delete(503);
    const sent = await made(id);
    expect(sent.names).toEqual(['Robin']);
    await wipe();
    await setup(100, [], 'Sam', { paper: true });
    await sameMoment();
    await db.texts.delete(101);
    const [target] = await targetsOf(codeOf(sent.link));
    expect([target.fresh.map(j => [j.textAId, j.textBId]), target.missing]).toEqual([[[102, 104]], 1]);
  });

  it('geeft bij papier zonder gedeelde sleutel geen link, en past niet bij een andere sleutel', async () => {
    const id = await setup(500, VOTES, 'Robin', { paper: true });
    const code = codeOf((await made(id)).link);
    await db.assignments.update(id, { linkKey: 'andere sleutel' });
    expect(await targetsOf(code)).toEqual([]);
    await db.assignments.update(id, { linkKey: undefined });
    expect(await makeChoicesLink(id)).toBe('no-key');
  });

  it('krijgt de sleutel via Deel met collega, ook bij opnieuw delen', async () => {
    let blob!: Blob;
    vi.stubGlobal('document', { createElement: () => ({ click() {} }), body: { appendChild() {}, removeChild() {} } });
    vi.spyOn(URL, 'createObjectURL').mockImplementation(b => { blob = b as Blob; return 'blob:x'; });
    const id = await setup(100, [], 'Sam', { paper: true });
    await db.assignments.update(id, { linkKey: undefined });
    await exportTextsOnly(id);
    const { linkKey } = (await db.assignments.get(id))!;
    expect(linkKey).toBeTruthy();
    await exportTextsOnly(id);
    expect((await db.assignments.get(id))!.linkKey).toBe(linkKey);
    await wipe();
    const { compareId } = await openDataset(new File([blob], 'x.json'));
    expect((await db.assignments.get(compareId!))!.linkKey).toBe(linkKey);
    // De eigenaar zette een back-up van vóór het delen terug en opent daarna een bestand met de sleutel
    await db.assignments.update(compareId!, { linkKey: undefined });
    await importDataset(new File([blob], 'x.json'));
    expect((await db.assignments.get(compareId!))!.linkKey).toBe(linkKey);
    await db.assignments.update(compareId!, { linkKey: 'eigen' });
    await importDataset(new File([blob], 'x.json'));
    expect((await db.assignments.get(compareId!))!.linkKey).toBe('eigen');
    await db.assignments.update(compareId!, { linkKey: undefined }); // eerder ontvangen, van vóór de sleutel
    await openDataset(new File([blob], 'x.json'));
    expect((await db.assignments.get(compareId!))!.linkKey).toBe(linkKey);
  });

  it('noemt ook een opdracht waaruit een tekst weg is, naast een volledige kopie', async () => {
    const code = await linkFrom(500, VOTES);
    await setup(100, [], 'Sam');
    await db.texts.delete(104);
    await setup(200, [], 'Sam');
    expect((await targetsOf(code)).map(t => [t.assignment.id, t.fresh.length, t.missing])).toEqual([[200, 3, 0], [100, 2, 1]]);
  });

  it('zet geen verwijderde tekst terug als de opdracht intussen veranderde', async () => {
    const code = await linkFrom(500, VOTES);
    await setup(100, [], 'Sam');
    const [target] = await targetsOf(code);
    await db.texts.delete(102);
    await expect(openDataset(choicesFile(target), 100)).rejects.toThrow('gewijzigd of verwijderd');
    expect([await db.texts.count(), await db.judgements.count()]).toEqual([3, 0]);
  });

  it('past voor een half deel van 28 teksten, en geeft anders geen link', async () => {
    const pairs = Array.from({ length: 27 }, (_, i) => i + 1).flatMap(gap => Array.from({ length: 28 - gap }, (_, i): Vote => [i + 1, i + 1 + gap, 'A']));
    const half = await setup(500, pairs.slice(0, 98), 'Robin', { n: 28 });
    expect((await made(half)).link.length).toBeLessThan(1500);
    expect(await makeChoicesLink(await setup(1000, pairs.slice(0, 300), 'Robin', { n: 28 }))).toBeNull();
    expect(await makeChoicesLink(await setup(2000, [[1, 2, 'A', { isFinal: true }]]))).toBeNull();
    expect(await makeChoicesLink(await setup(3000, []))).toBeNull();
  });
});

describe('een link die niet klopt', () => {
  /** Een kwaadwillende link kan een kloppend controlegetal hebben */
  const sign = async (body: string) => {
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body)));
    return `1.${[...hash.slice(0, 4)].map(b => b.toString(16).padStart(2, '0')).join('')}.${body}`;
  };
  const raters = (list: unknown) => Buffer.from(JSON.stringify(list)).toString('base64url');
  const marks = '0000000111111111';
  const time = day(0).getTime().toString(36);

  it('wordt geweigerd als er iets wegviel of veranderde', async () => {
    const code = await linkFrom(500, VOTES);
    expect(await readChoices(code)).toHaveLength(3);
    for (let i = 0; i < code.length; i++) expect(await readChoices(code.slice(0, i))).toBe('broken');
    for (const bad of [`${code}0`, code.toUpperCase(), code.replace('.', ','), 'x'.repeat(1e6)]) expect(await readChoices(bad)).toBe('broken');
    expect(await readChoices('2.iets')).toBe('version');
  });

  it('wordt geweigerd bij onmogelijke inhoud, ook met een kloppend controlegetal', async () => {
    const sam = raters([['rater-sam', 'Sam']]);
    expect(await readChoices(await sign(`${marks}.${sam}.${time}.30`))).toHaveLength(1); // tekst 0 en 1, A wint
    for (const body of [
      `${marks}.${sam}.${time}.00`, // een tekst met zichzelf
      `${marks}.${sam}.${time}.z0`, // een tekst die niet bestaat
      `${marks}.${sam}.${time}.3`, // geen tijd
      `${marks}.${sam}.zzzzzzzzz.30`, // ver in de toekomst
      `${marks.slice(0, 8).repeat(2)}.${sam}.${time}.30`, // twee keer dezelfde tekst
      ...[[], {}, [['rater-sam']], [['sam', 'Sam']], [['rater-sam', 5]], [['rater-sam', ' ']], [['rater-sam', 'S\u202eam']], [['rater-sam', 'x'.repeat(101)]], null]
        .map(r => `${marks}.${raters(r)}.${time}.30`),
      `${marks}.____.${time}.30`,
    ]) expect(await readChoices(await sign(body)), body).toBe('broken');
  });
});
