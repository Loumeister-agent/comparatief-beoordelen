// Een bestaande database en oude back-ups moeten dezelfde rangorde en cijfers blijven geven.
// Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import ExcelJS from 'exceljs';
import { describe, it, expect, beforeAll } from 'vitest';
import { db } from '../db';
import { importDataset, importResultsFromXLSX } from '../exportImport';
import { calculateBradleyTerry } from '../bradley-terry';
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
  return calculateBradleyTerry(t, getEffectiveJudgements(j), 0.1, 0.1)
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
        "4. Tekst 3: 6.00",
      ]
    `);
  });

  it('importeert een oude JSON-back-up met dezelfde rangorde en cijfers', async () => {
    const backup = { assignment: { ...assignment, id: 1, title: 'Verzonnen back-up' }, texts, judgements };
    await importDataset(new File([JSON.stringify(backup)], 'oud.json'));
    const imported = await db.assignments.where('title').equals('Verzonnen back-up').first();
    expect(await ranking(imported!.id!)).toEqual(await ranking(1));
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
