// Een bestaande database en oude back-ups moeten dezelfde rangorde en cijfers blijven geven.
// Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import ExcelJS from 'exceljs';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { db } from '../db';
import { exportDataset, exportTextsOnly, importCSV, importDataset, importResultsFromXLSX } from '../exportImport';
import { saveAssignmentMeta } from '../assignment-meta';
import { countNotBackedUp, saveToFile } from '../backup';
import { makeChoicesLink } from '../choices-link';
import { isReceived, openDataset, beforeImport } from '../shared-file';
import { calculateBradleyTerry } from '../bradley-terry';
import { groupsOnly, perTextOf } from '../per-text';
import { getEffectiveJudgements } from '../effective-judgements';

// Node kent geen FileReader; de import gebruikt alleen deze twee methoden.
class NodeFileReader {
  onload?: (e: { target: { result: unknown } }) => void;
  onerror?: () => void;
  readAsText(file: File) { this.read(file.text()); }
  readAsArrayBuffer(file: File) { this.read(file.arrayBuffer()); }
  private read(data: Promise<unknown>) {
    data.then(result => this.onload?.({ target: { result } }), () => this.onerror?.());
  }
}
globalThis.FileReader = NodeFileReader as unknown as typeof FileReader;

const assignment = { title: 'Verzonnen opdracht', genre: 'Betoog', createdAt: new Date(2025, 0, 1), updatedAt: new Date(2025, 0, 1) };
const texts = [1, 2, 3, 4].map(id => ({
  id, assignmentId: 1, content: `Verzonnen tekst ${id}`, originalFilename: `verzonnen${id}.txt`,
  anonymizedName: `Tekst ${id}`, createdAt: new Date(2025, 0, 1),
}));
const judgements = ([[1, 2, 'A'], [2, 3, 'A'], [3, 4, 'A'], [1, 3, 'A'], [2, 4, 'B'], [1, 4, 'EQUAL']] as const)
  .map(([textAId, textBId, winner], i) => ({
    id: i + 1, assignmentId: 1, textAId, textBId, winner, createdAt: new Date(2025, 0, 2, i),
  }));

async function ranking(assignmentId: number) {
  const t = await db.texts.where('assignmentId').equals(assignmentId).toArray();
  const j = await db.judgements.where('assignmentId').equals(assignmentId).toArray();
  return calculateBradleyTerry(t, getEffectiveJudgements(j), 0.1)
    .sort((a, b) => a.rank - b.rank)
    .map(r => `${r.rank}. ${t.find(x => x.id === r.textId)!.anonymizedName}: ${r.grade.toFixed(2)}`);
}

describe('bestaande gegevens', () => {
  beforeAll(async () => {
    // Database van vóór schema 4: geen pairKey, source, isFinal of assignmentMeta.
    const old = new Dexie('AssessmentDB');
    old.version(3).stores({
      assignments: '++id, title, createdAt',
      texts: '++id, assignmentId, anonymizedName',
      judgements: '++id, assignmentId, textAId, textBId, createdAt',
      scores: '++id, assignmentId, textId, rank',
      previousFits: '++id, assignmentId, calculatedAt',
    });
    await old.table('assignments').add({ id: 1, ...assignment });
    await old.table('texts').bulkAdd(texts);
    await old.table('judgements').bulkAdd(judgements);
    old.close();
  });

  it('opent een oude database en geeft dezelfde rangorde en cijfers', async () => {
    await db.open();
    expect(await db.judgements.get(1)).toMatchObject({ pairKey: '1-2', source: 'human', isFinal: false });
    expect(await db.assignmentMeta.get(1)).toMatchObject({ gradeBase: 7, gradeScale: 1.2, gradeMin: 1, gradeMax: 10 });
    expect(await ranking(1)).toMatchInlineSnapshot(`
      [
        "1. Tekst 1: 9.00",
        "2. Tekst 4: 7.00",
        "3. Tekst 2: 6.00",
        "3. Tekst 3: 6.00",
      ]
    `);
  });

  it('importeert een oude JSON-back-up met dezelfde rangorde en cijfers', async () => {
    const backup = { assignment: { ...assignment, id: 1, title: 'Verzonnen back-up' }, texts, judgements };
    await importDataset(new File([JSON.stringify(backup)], 'oud.json'));
    const imported = await db.assignments.where('title').equals('Verzonnen back-up').first();
    expect(await ranking(imported!.id!)).toEqual(await ranking(1));
  });

  it('bewaart het gekozen aantal in back-up en deelbestand, en laat oudere opdrachten op 20 met cijfers', async () => {
    expect(groupsOnly(await db.assignments.get(1), [3, 3, 3, 3])).toBe(false);
    expect(perTextOf(await db.assignments.get(1), 4)).toBe(20);

    let blob!: Blob;
    vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
    vi.stubGlobal('document', { createElement: () => ({ click() {} }), body: { appendChild() {}, removeChild() {} } });
    vi.spyOn(URL, 'createObjectURL').mockImplementation(b => { blob = b as Blob; return 'blob:x'; });
    for (const [title, write] of [['Verzonnen keuze', exportDataset], ['Verzonnen gedeelde keuze', exportTextsOnly]] as const) {
      const id = await db.assignments.add({ ...assignment, title, comparisonsPerText: 7 });
      await db.texts.bulkAdd(texts.map(({ id: _, ...t }) => ({ ...t, assignmentId: id })));
      await write(id);
      await db.assignments.delete(id);
      await db.texts.where('assignmentId').equals(id).delete();
      await importDataset(new File([blob], 'keuze.json'));
      expect(perTextOf(await db.assignments.where('title').equals(title).first(), 28)).toBe(7);
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('importeert oude Excel-resultaten met dezelfde rangorde en cijfers', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Resultaten');
    sheet.addRow(['Tekst', 'Rang', 'Label', 'Cijfer', 'Theta', 'SE', 'Betrouwbaarheid']);
    sheet.addRow(['Tekst A', 1, 'Topgroep', '8,4', '1,2', '0,6', 'Voldoende']);
    sheet.addRow(['Tekst B', 2, 'Gemiddeld', 5.6, -1.2, 0.6, 'Voldoende']);
    await importResultsFromXLSX(new File([await workbook.xlsx.writeBuffer()], 'verzonnen_resultaten.xlsx'));
    const scores = await db.scores.orderBy('rank').toArray();
    expect(scores.map(s => [s.rank, s.grade, s.theta, s.standardError])).toEqual([[1, 8.4, 1.2, 0.6], [2, 5.6, -1.2, 0.6]]);
  });
});

describe('samenvoegen van twee beoordelaars', () => {
  const date = (i: number) => new Date(2025, 1, 1, i);
  const vote = (raterId: string, textAId: number, textBId: number, winner: 'A' | 'B', i: number) =>
    ({ assignmentId: 1, textAId, textBId, winner, raterId, createdAt: date(i), pairKey: `${textAId}-${textBId}` });
  const mine = [vote('een', 1, 2, 'A', 1), vote('een', 2, 3, 'A', 2)];
  const theirs = [vote('twee', 1, 2, 'B', 3), vote('twee', 2, 3, 'B', 4), vote('twee', 1, 3, 'B', 5)];
  const file = (title: string, list: object[], textList: object[] = texts) =>
    new File([JSON.stringify({ assignment: { ...assignment, title }, texts: textList, judgements: list })], 'x.json');
  const stored = async (title: string) => {
    const a = await db.assignments.where('title').equals(title).first();
    return db.judgements.where('assignmentId').equals(a!.id!).toArray();
  };

  it('houdt beide oordelen over hetzelfde paar en verdubbelt niet bij opnieuw importeren', async () => {
    await importDataset(file('Samen', mine));
    expect((await importDataset(file('Samen', theirs))).newJudgements).toBe(3);
    expect((await importDataset(file('Samen', theirs))).newJudgements).toBe(0);
    expect((await importDataset(file('Samen', mine))).newJudgements).toBe(0);
    expect(getEffectiveJudgements(await stored('Samen'))).toHaveLength(5);
  });

  it('herstelt een teambestand volledig in een lege opdracht', async () => {
    expect((await importDataset(file('Team', [...mine, ...theirs]))).newJudgements).toBe(5);
  });

  it('verdubbelt niet als createdAt ontbreekt', async () => {
    const undated = mine.map(({ createdAt, ...j }) => j);
    expect((await importDataset(file('Zonder datum', undated))).newJudgements).toBe(2);
    expect((await importDataset(file('Zonder datum', undated))).newJudgements).toBe(0);
  });

  it('groepeert op tekst-ids, niet op de meegekomen pairKey van de collega', async () => {
    // Bij de collega hebben dezelfde teksten andere ids; pairKey "1-2" hoort hier bij een ander paar.
    const ids: Record<number, number> = { 1: 2, 2: 3, 3: 1 };
    const theirTexts = texts.slice(0, 3).map(t => ({ ...t, id: ids[t.id] }));
    await importDataset(file('Andere ids', mine, texts.slice(0, 3)));
    await importDataset(file('Andere ids', [vote('een', ids[2], ids[3], 'B', 6)], theirTexts));
    // Nieuwer oordeel van dezelfde beoordelaar over paar 2-3 vervangt het oude; paar 1-2 blijft staan.
    expect(getEffectiveJudgements(await stored('Andere ids')).map(j => j.createdAt.getHours()).sort()).toEqual([1, 6]);
  });
});

describe('Stuur terug bij een ontvangen opdracht', () => {
  const store = new Map<string, string>();
  beforeAll(() => vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  }));
  afterAll(() => vi.unstubAllGlobals());

  const shared = (title: string, prefix = 'verzonnen') => new File([JSON.stringify({
    assignment: { ...assignment, title },
    texts: texts.map(t => ({ ...t, originalFilename: `${prefix}${t.id}.txt` })),
    judgements: [],
  })], 'gedeeld.json');
  const receive = async (title: string) => {
    const { compareId } = await openDataset(shared(title));
    expect(isReceived(compareId!)).toBe(true);
    return compareId!;
  };

  it('stelt voor een net teruggezette back-up geen nieuwe voor, wel als er een bestand van een collega bij komt', async () => {
    const backup = { assignment: { ...assignment, title: 'Teruggezet' }, texts, judgements, assignmentMeta: { assignmentId: 1 } };
    const { result } = await openDataset(new File([JSON.stringify(backup)], 'back-up.json'));
    expect(await countNotBackedUp(result.assignmentId)).toBe(0);
    const theirs = { ...backup, assignmentMeta: undefined, judgements: judgements.slice(0, 2).map(j => ({ ...j, raterId: 'rater-robin' })) };
    await openDataset(new File([JSON.stringify(theirs)], 'terug.json'));
    expect(await countNotBackedUp(result.assignmentId)).toBe(2);
  });

  it('neemt het nieuwe aantal over als de collega de opdracht opnieuw deelt', async () => {
    const id = await receive('Opnieuw gedeeld');
    const again = JSON.parse(await shared('Opnieuw gedeeld').text());
    again.assignment.comparisonsPerText = 14;
    expect((await openDataset(new File([JSON.stringify(again)], 'gedeeld.json'))).compareId).toBe(id);
    expect((await db.assignments.get(id))!.comparisonsPerText).toBe(14);
  });

  it('blijft bij hetzelfde bestand', async () => {
    const id = await receive('Zelfde');
    expect((await openDataset(shared('Zelfde'))).compareId).toBe(id);
    expect(isReceived(id)).toBe(true);
  });

  describe('opnieuw gedeeld met een leerling erbij', () => {
    const late = { id: 9, assignmentId: 1, content: 'Verzonnen tekst van Fenna', originalFilename: '', anonymizedName: 'Tekst 9', createdAt: new Date(2025, 0, 3) };
    const again = async (title: string, change: (data: { assignment: object; texts: object[] }) => void = () => {}, key?: string) => {
      const data = JSON.parse(await shared(title).text());
      data.assignment.linkKey = key;
      const first = (await openDataset(new File([JSON.stringify(data)], 'gedeeld.json'))).compareId!;
      await db.judgements.add({ ...judgements[0], id: undefined, assignmentId: first, raterId: 'rater-bert', raterName: 'Bert' });
      data.texts.push(late);
      data.assignment.names = ['fenna'];
      change(data);
      const second = (await openDataset(new File([JSON.stringify(data)], 'gedeeld.json'))).compareId;
      return { first, second };
    };

    it('houdt Stuur terug, de keuzes en dekt de nieuwe naam af', async () => {
      const { first, second } = await again('Late leerling', undefined, 'sleutel');
      expect(second).toBe(first);
      expect(isReceived(first)).toBe(true);
      expect(await db.texts.where('assignmentId').equals(first).count()).toBe(texts.length + 1);
      expect(await db.judgements.where('assignmentId').equals(first).count()).toBe(1);
      expect((await db.assignments.get(first))!.names).toEqual(['fenna']);
    });

    it('ook zonder sleutel, en als de collega tegelijk een leerling weghaalde', async () => {
      const old = await again('Late leerling, oud');
      expect(isReceived(old.first)).toBe(true);
      const swapped = await again('Late leerling, gewisseld', d => { d.texts.splice(0, 1); }, 'sleutel');
      expect(swapped.second).toBe(swapped.first);
      expect(isReceived(swapped.first)).toBe(true);
    });

    it('komt terug als een eerdere versie van de app de knop weghaalde', async () => {
      const id = await receive('Hersteld delen');
      store.set(`afzender-${id}`, 'Anja');
      store.delete(`terugsturen-${id}`);
      const data = { ...JSON.parse(await shared('Hersteld delen').text()), sharedBy: 'Anja' };
      expect((await openDataset(new File([JSON.stringify(data)], 'x.json'))).compareId).toBe(id);
      expect(isReceived(id)).toBe(true);
    });
  });

  it('houdt een tweede collega met dezelfde titel maar andere teksten apart', async () => {
    const id = await receive('Dubbel');
    const other = (await openDataset(shared('Dubbel', 'ander'))).compareId;
    expect(other).not.toBe(id);
    expect(isReceived(other!)).toBe(true);
    expect(isReceived(id)).toBe(true);
    expect(await db.texts.where('assignmentId').equals(id).count()).toBe(texts.length);
  });

  it('verschijnt niet bij een eigen opdracht met dezelfde titel', async () => {
    const id = await db.assignments.add({ ...assignment, title: 'Eigen' });
    expect((await openDataset(shared('Eigen'))).compareId).toBeUndefined();
    expect(isReceived(id)).toBe(false);
  });

  /** Wat "Stuur terug" meestuurt */
  const sentBack = async (id: number) => {
    let blob!: Blob;
    vi.stubGlobal('document', { createElement: () => ({ click() {} }), body: { appendChild() {}, removeChild() {} } });
    const spy = vi.spyOn(URL, 'createObjectURL').mockImplementation(b => { blob = b as Blob; return 'blob:x'; });
    await saveToFile(id, { settings: false });
    spy.mockRestore();
    return JSON.parse(await blob.text()) as { assignment: { names?: string[] }; texts: { anonymizedName: string }[]; judgements: object[] };
  };
  const names = async (id: number) => (await sentBack(id)).texts.map(t => t.anonymizedName);
  const first = ['Tekst 1', 'Tekst 2', 'Tekst 3', 'Tekst 4'];

  it('stuurt teksten uit een CSV-bestand, een Excel-bestand of een mislukte import niet mee, ook bij een oud kenmerk', async () => {
    const id = await receive('Via CSV');
    store.set(`terugsturen-${id}`, 'ja');
    const csv = new File(['title,genre,originalFilename,anonymizedName\nVia CSV,Betoog,x.txt,Tekst 9'], 'x.csv');
    await beforeImport(() => importCSV(csv));
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Resultaten');
    ws.addRow(['Tekst', 'Rang', 'Label', 'Cijfer', 'Theta', 'SE', 'Betrouwbaarheid']);
    ws.addRow(['Tekst 8', 1, 'Gemiddeld', 7, 0, 1, 'Resultaat betrouwbaar']);
    await beforeImport(async () => importResultsFromXLSX(new File([await wb.xlsx.writeBuffer()], 'Via CSV_resultaten.xlsx')));
    await expect(beforeImport(async () => {
      await db.texts.add({ ...texts[0], id: undefined, anonymizedName: 'Tekst 7', assignmentId: id, createdAt: new Date(2025, 0, 4) });
      throw new Error('mislukt');
    })).rejects.toThrow('mislukt');
    expect(await db.texts.where('assignmentId').equals(id).count()).toBe(7);
    expect(isReceived(id)).toBe(true);
    expect(await names(id)).toEqual(first);
  });

  it('stuurt een leerling van een andere collega niet mee, ook niet met dezelfde sleutel, en noemt dat geen back-up', async () => {
    const data = JSON.parse(await shared('Via Carla').text());
    Object.assign(data, { sharedBy: 'Anja', sharedFrom: 'anja-laptop' });
    data.assignment.linkKey = 'sleutel';
    const open = async () => (await openDataset(new File([JSON.stringify(data)], 'x.json'))).compareId!;
    const id = await open();
    const own = await db.texts.where('assignmentId').equals(id).toArray();
    const vote = (a: number, b: number, hour: number) => db.judgements.add({ assignmentId: id, textAId: a, textBId: b, winner: 'A', raterId: 'rater-bert', raterName: 'Bert', createdAt: new Date(2025, 0, 5, hour) });
    await vote(own[0].id!, own[1].id!, 1);
    Object.assign(data, { sharedBy: 'Carla', sharedFrom: 'carla-laptop' });
    data.texts.push({ ...texts[0], id: 9, content: 'Leerling van Carla', originalFilename: '', anonymizedName: 'Tekst 9', createdAt: new Date(2025, 0, 3) });
    expect(await open()).toBe(id);
    const extra = (await db.texts.where('assignmentId').equals(id).toArray()).find(t => t.anonymizedName === 'Tekst 9')!;
    await vote(own[0].id!, extra.id!, 2);

    const back = await sentBack(id);
    expect(back.texts.map(t => t.anonymizedName)).toEqual(first);
    expect(back.judgements).toHaveLength(1);
    expect(await countNotBackedUp(id)).toBe(2);
    vi.stubGlobal('location', { origin: 'https://voorbeeld.test' });
    const { link } = await makeChoicesLink(id) as { link: string };
    expect(link.split('.').at(-4)).toHaveLength(4 * 8); // vier kenmerken, niet dat van de leerling van Carla

    // Anja deelt opnieuw met haar eigen extra leerling: die gaat wel mee, ook als ze haar naam pas later invulde
    data.texts.at(-1).content = 'Leerling van Anja';
    data.texts.at(-1).anonymizedName = 'Tekst 10';
    data.texts.at(-1).createdAt = new Date(2025, 0, 4);
    Object.assign(data, { sharedBy: undefined, sharedFrom: 'anja-laptop' });
    expect(await open()).toBe(id);
    expect(await names(id)).toEqual([...first, 'Tekst 10']);
  });

  it.each([
    ['oude versie, zonder naam', undefined, true],
    ['nieuwe versie, zonder naam', 'anja-laptop', false],
  ])('behandelt een onbekende afzender als een ander, ook bij nog eens openen (%s)', async (title, sharedFrom, legacy) => {
    const data = { ...JSON.parse(await shared(title).text()), sharedFrom };
    const open = async () => (await openDataset(new File([JSON.stringify(data)], 'x.json'))).compareId!;
    const id = await open();
    if (legacy) store.set(`terugsturen-${id}`, 'ja');
    Object.assign(data, { sharedBy: 'Carla', sharedFrom: 'carla-laptop' });
    data.assignment.names = ['fenna'];
    data.texts.push({ ...texts[0], id: 9, content: 'Volgens Fenna klopt dat', originalFilename: '', anonymizedName: 'Tekst 9', createdAt: new Date(2025, 0, 3) });
    expect(await open()).toBe(id);
    expect(await open()).toBe(id);
    expect((await db.assignments.get(id))!.names).toEqual(['fenna']); // hier wel afdekken
    const back = await sentBack(id);
    expect(back.texts.map(t => t.anonymizedName)).toEqual(first);
    expect(JSON.stringify(back)).not.toMatch(/fenna/i);

    // Staat de naam in een opmerking die meegaat, dan blijft hij daar ook bij de collega afgedekt
    const own = await db.texts.where('assignmentId').equals(id).toArray();
    await db.judgements.add({ assignmentId: id, textAId: own[0].id!, textBId: own[1].id!, winner: 'A', commentA: 'opbouw zoals bij Fenna', createdAt: new Date(2025, 0, 5) });
    expect((await sentBack(id)).assignment.names).toEqual(['fenna']);
  });

  it('stuurt een tekst die je weghaalde en uit je back-up terugzette gewoon mee', async () => {
    const id = await receive('Teruggezette tekst');
    const backup = { assignment: await db.assignments.get(id), texts: await db.texts.where('assignmentId').equals(id).toArray(), judgements: [], assignmentMeta: { assignmentId: id } };
    await db.texts.delete(backup.texts[2].id!);
    await beforeImport(() => importDataset(new File([JSON.stringify(backup)], 'back-up.json')));
    expect((await names(id)).sort()).toEqual(first);
  });
});

describe('instellingen bewaren', () => {
  it('werkt ook bij een geïmporteerde opdracht zonder instellingen, en houdt de rest', async () => {
    await importDataset(new File([JSON.stringify({ assignment: { ...assignment, title: 'Zonder instellingen' }, texts, judgements })], 'x.json'));
    const id = (await db.assignments.where('title').equals('Zonder instellingen').first())!.id!;
    expect(await db.assignmentMeta.get(id)).toBeUndefined();
    await saveAssignmentMeta(id, { gradeBase: 6 });
    await saveAssignmentMeta(id, { anchors: [{ textId: 1, grade: 8 }] });
    expect(await db.assignmentMeta.get(id)).toMatchObject({ gradeBase: 6, anchors: [{ textId: 1, grade: 8 }], judgementMode: 'accumulate' });
  });
});

describe('instellingen in de back-up', () => {
  let blob: Blob;
  beforeAll(() => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
    vi.stubGlobal('document', { createElement: () => ({ click() {} }), body: { appendChild() {}, removeChild() {} } });
    vi.spyOn(URL, 'createObjectURL').mockImplementation(b => { blob = b as Blob; return 'blob:x'; });
    vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'raterName' ? 'Verzonnen Afzender' : null), setItem() {} });
  });
  afterAll(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  const settings = { gradeBase: 6, gradeScale: 1.5, gradeMin: 2, gradeMax: 9, gradeBand: { low: 4, high: 8.5 }, gradeRounding: 0.5 as const };
  const find = async (title: string) => (await db.assignments.where('title').equals(title).first())!.id!;
  const exported = async (run: Promise<unknown>) => { await run; return JSON.parse(await blob.text()); };
  const open = (data: object) => importDataset(new File([JSON.stringify(data)], 'x.json'));

  /** Opdracht met eigen instellingen en een vast cijfer op Tekst 2. */
  async function make(title: string) {
    await open({ assignment: { ...assignment, title }, texts, judgements });
    const id = await find(title);
    const text = (await db.texts.where('assignmentId').equals(id).toArray()).find(t => t.anonymizedName === 'Tekst 2')!;
    await saveAssignmentMeta(id, { ...settings, anchors: [{ textId: text.id!, grade: 8 }] });
    return id;
  }

  it('zet cijferinstellingen en vaste cijfers terug, op de nieuwe tekst-ids', async () => {
    const data = await exported(exportDataset(await make('Bron')));
    await open({ ...data, assignment: { ...data.assignment, title: 'Hersteld' } });
    const id = await find('Hersteld');
    const meta = (await db.assignmentMeta.get(id))!;
    expect(meta).toMatchObject(settings);
    const anchored = await db.texts.get(meta.anchors![0].textId);
    expect(anchored).toMatchObject({ assignmentId: id, anonymizedName: 'Tekst 2' });
  });

  it('overschrijft bestaande instellingen niet en meldt dat', async () => {
    const data = await exported(exportDataset(await make('Samenvoegen')));
    expect((await open(data)).settingsSkipped).toBe(false);
    const result = await open({ ...data, assignmentMeta: { ...data.assignmentMeta, gradeBase: 8 } });
    expect(result.settingsSkipped).toBe(true);
    expect((await open({ ...data, assignmentMeta: { ...data.assignmentMeta, gradeBand: { low: 3, high: 8.5 } } })).settingsSkipped).toBe(true);
    expect(await db.assignmentMeta.get(await find('Samenvoegen'))).toMatchObject(settings);
  });

  it('meldt een andere afspraak of een ander lespunt uit het bestand en laat de eigen staan', async () => {
    const id = await make('Afspraken');
    const data = await exported(exportDataset(id));
    const other = { ...data, assignment: { ...data.assignment, afspraak: 'eerst de opbouw' }, assignmentMeta: { ...data.assignmentMeta, lessonPoint: 'mooi slot' } };
    expect(await open(other)).toMatchObject({ agreement: 'added', lessonPointSkipped: true });
    expect(await open(other)).toMatchObject({ agreement: undefined });
    await db.assignments.update(id, { afspraak: 'eerst de bronnen' });
    await saveAssignmentMeta(id, { lessonPoint: 'mooi slot' });
    expect(await open(other)).toMatchObject({ agreement: 'skipped', lessonPointSkipped: false });
    expect((await db.assignments.get(id))!.afspraak).toBe('eerst de bronnen');
    expect(await open(data)).toMatchObject({ agreement: undefined, lessonPointSkipped: false });
  });

  it('maakt bij een oude back-up geen instellingen aan', async () => {
    const result = await open({ assignment: { ...assignment, title: 'Oud' }, texts, judgements });
    expect(result.settingsSkipped).toBe(false);
    expect(await db.assignmentMeta.get(await find('Oud'))).toBeUndefined();
  });

  it('stuurt geen instellingen mee bij Stuur terug of Deel met collega', async () => {
    const id = await make('Delen');
    expect(await exported(exportDataset(id, { settings: false }))).not.toHaveProperty('assignmentMeta');
    const shared = await exported(exportTextsOnly(id));
    expect(shared).not.toHaveProperty('assignmentMeta');
    expect(shared.sharedBy).toBe('Verzonnen Afzender');
  });

  it('waarschuwt als een andere docent onder dezelfde naam oordeelde, niet bij een herziening', async () => {
    const file = (hour: number, extra: object[] = []) => {
      const own = judgements.map(j => ({ ...j, raterId: 'rater-docent', raterName: 'Docent', createdAt: new Date(2025, 0, hour, j.id) }));
      return new File([JSON.stringify({ assignment: { ...assignment, id: 1, title: 'Verzonnen dubbele naam' }, texts, judgements: [...own, ...extra] })], 'x.json');
    };
    const revision = { ...judgements[0], id: 7, winner: 'B', raterId: 'rater-docent', raterName: 'Docent', createdAt: new Date(2025, 0, 9) };

    expect((await importDataset(file(3))).sameName.pairs).toBe(0);
    expect((await importDataset(file(3))).sameName.pairs).toBe(0); // zelfde bestand nog eens
    expect((await importDataset(file(3, [revision]))).sameName.pairs).toBe(0); // eigen herziening
    expect((await importDataset(file(4))).sameName).toEqual({ pairs: 6, names: ['Docent'] });
  });
});

describe('gelijke namen en oude back-ups', () => {
  let blob: Blob;
  beforeAll(() => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
    vi.stubGlobal('document', { createElement: () => ({ click() {} }), body: { appendChild() {}, removeChild() {} } });
    vi.spyOn(URL, 'createObjectURL').mockImplementation(b => { blob = b as Blob; return 'blob:x'; });
  });
  afterAll(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  const names = ['Sam', 'Sam', 'Kim', 'Bo'];
  // Teksten op papier: geen inhoud, bestandsnaam = naam, soms op dezelfde milliseconde
  const paper = names.map((name, i) => ({ id: i + 1, assignmentId: 1, content: '', originalFilename: name, anonymizedName: name, createdAt: new Date(2025, 0, 1) }));
  const file = (title: string, textList: object[] = paper, list: object[] = judgements) =>
    new File([JSON.stringify({ assignment: { ...assignment, title }, texts: textList, judgements: list })], 'x.json');
  const find = async (title: string) => (await db.assignments.where('title').equals(title).first())!.id!;
  const own = (id: number) => db.texts.where('assignmentId').equals(id).toArray();
  const backup = async (id: number) => { await exportDataset(id); return JSON.parse(await blob.text()); };

  it('houdt twee leerlingen met dezelfde naam uit elkaar bij terugzetten, met elk hun vaste cijfer', async () => {
    await importDataset(file('Sam bron'));
    const id = await find('Sam bron');
    const [sam1, sam2] = await own(id);
    await saveAssignmentMeta(id, { anchors: [{ textId: sam1.id!, grade: 9 }, { textId: sam2.id!, grade: 4 }] });
    const data = await backup(id);
    data.assignment.title = 'Sam hersteld';
    await importDataset(new File([JSON.stringify(data)], 'x.json'));
    const restored = await find('Sam hersteld');
    expect((await own(restored)).map(t => t.anonymizedName)).toEqual(names);
    expect(await ranking(restored)).toEqual(await ranking(id));
    const { anchors } = (await db.assignmentMeta.get(restored))!;
    expect(new Set(anchors!.map(a => a.textId)).size).toBe(2);
  });

  it('voegt bij opnieuw openen niets toe', async () => {
    await importDataset(file('Sam nogmaals'));
    expect(await importDataset(file('Sam nogmaals'))).toMatchObject({ newTexts: 0, newJudgements: 0 });
  });

  it('koppelt op uploadmoment als een van de twee gelijke namen al verwijderd is', async () => {
    const dated = paper.map((t, i) => ({ ...t, createdAt: new Date(2025, 0, 1, i) }));
    await importDataset(file('Sam weg', dated, []));
    const id = await find('Sam weg');
    const [first, second] = await own(id);
    await db.texts.delete(first.id!);
    await importDataset(file('Sam weg', dated, [judgements[3]])); // paar 1-3: de eerste Sam tegen Kim
    const [judgement] = await db.judgements.where('assignmentId').equals(id).toArray();
    expect(judgement.textAId).not.toBe(second.id);
  });

  it('meldt ontbrekende instellingen bij een oude back-up, niet bij een nieuwe of een deelbestand', async () => {
    expect((await importDataset(file('Oud zonder'))).settingsMissing).toBe(true);
    const data = await backup(await find('Oud zonder')); // nooit iets ingesteld
    data.assignment.title = 'Nieuw met';
    expect((await importDataset(new File([JSON.stringify(data)], 'x.json'))).settingsMissing).toBe(false);
    expect((await importDataset(file('Deelbestand', paper, []))).settingsMissing).toBe(false);
  });
});

describe('andere klas met dezelfde titel', () => {
  const list = (names: string[], content: (n: string) => string, day = 1) => names.map((n, i) =>
    ({ id: i + 1, assignmentId: 1, content: content(n), originalFilename: `${n}.txt`, anonymizedName: n, createdAt: new Date(2025, 0, day) }));
  const file = (title: string, textList: object[]) =>
    new File([JSON.stringify({ assignment: { ...assignment, title }, texts: textList, judgements: [] })], 'x.json');
  const count = (id: number) => db.texts.where('assignmentId').equals(id).count();

  it('wordt een aparte opdracht, en opnieuw openen komt weer daar uit', async () => {
    const first = await importDataset(file('Betoog 4', list(['Sam', 'Kim'], n => `klas a ${n}`)));
    const other = file('Betoog 4', list(['Sam', 'Kim'], n => `klas b ${n}`, 2));
    const second = await importDataset(other);
    expect(second).toMatchObject({ isNew: true, sameTitle: true, newTexts: 2 });
    expect(await count(first.assignmentId)).toBe(2);
    expect(await importDataset(other)).toMatchObject({ isNew: false, assignmentId: second.assignmentId, newTexts: 0 });
  });

  it('voegt samen met een aangevulde opdracht en met dezelfde papieren klas', async () => {
    const grown = await importDataset(file('Aangevuld', list(['Sam', 'Kim'], n => n)));
    expect(await importDataset(file('Aangevuld', list(['Sam', 'Kim', 'Bo'], n => n, 2))))
      .toMatchObject({ assignmentId: grown.assignmentId, newTexts: 1 });
    const paper = await importDataset(file('Papier', list(['Sam', 'Kim'], () => '')));
    expect(await importDataset(file('Papier', list(['Sam', 'Kim'], () => '', 2))))
      .toMatchObject({ assignmentId: paper.assignmentId, newTexts: 0 });
    expect(await importDataset(file('Papier', list(['Bo', 'Lux'], () => '', 3)))).toMatchObject({ isNew: true });
  });
});

describe('instellingen uit een ouder bestand alsnog overnemen', () => {
  it('via back-up, verwijderen, oud bestand en back-up openen blijft alles bewaard', async () => {
    const data = (gradeBase: number, textList: object[], list: object[]) => new File([JSON.stringify({
      assignment: { ...assignment, title: 'Uitweg' }, texts: textList, judgements: list, assignmentMeta: { assignmentId: 1, gradeBase },
    })], 'x.json');
    const old = () => data(6, texts.slice(0, 3), judgements.slice(0, 2));
    const newer = data(8, texts, judgements); // de back-up met later toegevoegde leerling en oordelen
    const first = await importDataset(old());
    await db.texts.where('assignmentId').equals(first.assignmentId).delete();
    await db.judgements.where('assignmentId').equals(first.assignmentId).delete();
    await db.assignments.delete(first.assignmentId);
    const { assignmentId } = await importDataset(old());
    await importDataset(newer);
    expect(await db.texts.where('assignmentId').equals(assignmentId).count()).toBe(4);
    expect(await db.judgements.where('assignmentId').equals(assignmentId).count()).toBe(judgements.length);
    expect(await db.assignmentMeta.get(assignmentId)).toMatchObject({ gradeBase: 6 });
  });
});

describe('eindoordeel van een collega en de telling na samenvoegen', () => {
  const vote = (raterId: string, textAId: number, textBId: number, winner: 'A' | 'B', hour: number, isFinal = false) =>
    ({ assignmentId: 1, textAId, textBId, winner, raterId, isFinal, createdAt: new Date(2025, 5, 1, hour) });
  const file = (list: object[], title = 'Eindoordeel') =>
    new File([JSON.stringify({ assignment: { ...assignment, title }, texts, judgements: list })], 'x.json');

  it('telt een teruggezette opdracht zoals de kaart op het startscherm, zonder herziene keuzes', async () => {
    const backup = [vote('een', 1, 2, 'A', 1), vote('een', 1, 2, 'B', 2), vote('een', 2, 3, 'A', 3), vote('een', 2, 3, 'B', 4, true)];
    expect(await importDataset(file(backup, 'Teruggezet met herziening'))).toMatchObject({ isNew: true, newJudgements: 4, comparisons: 2 });
  });

  it('meldt een vervangen eindoordeel en wat niet meetelt', async () => {
    await importDataset(file([vote('een', 1, 2, 'A', 1), vote('een', 1, 2, 'A', 2, true)]));
    // Zelfde keuze, andersom opgeslagen: niets vervangen
    expect(await importDataset(file([vote('twee', 2, 1, 'B', 3, true)]))).toMatchObject({ replacedFinals: 0, notCounted: 0 });
    expect(await importDataset(file([vote('twee', 1, 2, 'B', 4, true), vote('drie', 1, 2, 'B', 5), vote('drie', 2, 3, 'A', 6)])))
      .toMatchObject({ newJudgements: 3, replacedFinals: 1, notCounted: 1 });
  });
});
