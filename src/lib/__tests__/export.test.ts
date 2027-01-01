// @vitest-environment jsdom
// Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import ExcelJS from 'exceljs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
// save schrijft in Node een bestand in de werkmap
const table = vi.hoisted(() => vi.fn());
const saved = vi.hoisted(() => ({ pdf: '', pages: 0 }));
vi.mock('jspdf-autotable', () => ({ default: table }));
vi.mock('jspdf', async (original) => {
  const { default: PDF } = await original<typeof import('jspdf')>();
  return { default: class extends PDF { save = (() => { saved.pdf = this.output(); saved.pages = this.getNumberOfPages(); }) as never; } };
});
import { db } from '../db';
import { exportFeedbackPDF, exportToCSV, exportToPDF, exportToXLSX, type ExportData } from '../export';
import { importResultsFromXLSX } from '../exportImport';

const row = (n: number, originalFilename: string, grade: number): ExportData => ({
  textId: n, anonymizedName: `Tekst ${n}`, originalFilename, rank: n, label: 'Gemiddeld', grade,
  theta: 1.23456, standardError: 0.7, reliability: 'Vaak genoeg vergeleken', judgementCount: 5,
});
const rows = [row(1, 'verzonnen, a.docx', 7.5), row(2, 'verzonnen-b.docx', 6)];

let blob: Blob;
beforeEach(() => {
  URL.createObjectURL = vi.fn((b: Blob) => { blob = b; return 'blob:x'; });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); });

const read = (b: Blob) => new Promise<ArrayBuffer>((ok) => {
  const reader = new FileReader();
  reader.onload = () => ok(reader.result as ArrayBuffer);
  reader.readAsArrayBuffer(b);
});

it('zet in CSV de bestandsnaam naast de tekst, ook met een komma erin', async () => {
  exportToCSV(rows, 'Verzonnen');
  const lines = new TextDecoder().decode(await read(blob)).split('\n');
  expect(lines[0]).toMatch(/^Tekst,Bestandsnaam,Rang,/);
  expect(lines[1]).toMatch(/^Tekst 1,"verzonnen, a",1,Gemiddeld,"7,5",/);
});

it('laat de kolom weg als de naam al in de tekst staat', async () => {
  exportToCSV([row(1, 'Tekst 1', 7)], 'Verzonnen');
  expect(new TextDecoder().decode(await read(blob))).toMatch(/^Tekst,Rang,/);
});

it('zet in Excel getallen, bestandsnamen en uitleg, en blijft te importeren', async () => {
  await exportToXLSX(rows, 'Verzonnen', 20);
  const buffer = await read(blob);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const [results, explanation] = wb.worksheets;
  expect((results.getRow(1).values as string[]).slice(1, 8))
    .toEqual(['Tekst', 'Bestandsnaam', 'Rang', 'Label', 'Cijfer', 'Theta', 'SE']);
  expect((results.getRow(2).values as unknown[]).slice(1, 8))
    .toEqual(['Tekst 1', 'verzonnen, a', 1, 'Gemiddeld', 7.5, 1.235, 0.7]);
  expect(results.getCell('E2').numFmt).toBe('0.0');
  expect(explanation.getColumn(1).values).toEqual(expect.arrayContaining(['Theta', 'SE']));
  expect(explanation.getCell('B1').value).toContain('een 7,0.');
  expect(results.getCell('F1').note).toBeTruthy();

  await importResultsFromXLSX(new File([buffer], 'Verzonnen_resultaten.xlsx'));
  expect((await db.scores.orderBy('rank').toArray()).map(s => [s.grade, s.theta, s.standardError]))
    .toEqual([[7.5, 1.235, 0.7], [6, 1.235, 0.7]]);
});

it('zet na een eerste ronde groepen en geen cijfer, rang of score in CSV en Excel', async () => {
  const groups = rows.map((r, i) => ({ ...r, place: { group: i, doubt: i ? [0] : [] } }));
  exportToCSV(groups, 'Verzonnen');
  const csv = new TextDecoder().decode(await read(blob));
  expect(csv.split('\n')).toEqual([
    'Tekst,Bestandsnaam,Groep,Twijfel,Aantal beoordelingen,Opmerkingen',
    'Tekst 1,"verzonnen, a",Bovenste groep,,5,',
    'Tekst 2,verzonnen-b,Middelste groep,Bovenste of middelste groep,5,',
  ]);

  await exportToXLSX(groups, 'Verzonnen', 7);
  const buffer = await read(blob);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const cells: string[] = [];
  wb.eachSheet(s => s.eachRow(r => r.eachCell(c => { cells.push(String(c.value)); })));
  expect(cells).toEqual(expect.arrayContaining(['Groep', 'Bovenste groep', 'Bovenste of middelste groep']));
  expect(cells.filter(c => /^(Cijfer|Rang|Label|Theta|SE|7\.5|6|1\.235|0\.7)$/.test(c))).toEqual([]);
  await expect(importResultsFromXLSX(new File([buffer], 'x.xlsx'))).rejects.toThrow('eerste ronde');
});

const waiting: ExportData = { textId: 9, anonymizedName: 'Tekst 9', reliability: 'Nog 3 vergelijkingen nodig voor een cijfer', judgementCount: 0 };

it('geeft een tekst met te weinig vergelijkingen in geen enkel bestand een cijfer, rang, label of groep', async () => {
  await db.scores.clear();
  const csv = async (data: ExportData[]) => { exportToCSV(data, 'Verzonnen'); return new TextDecoder().decode(await read(blob)).split('\n').at(-1); };
  expect(await csv([row(1, '', 7.5), waiting])).toBe('Tekst 9,,,,,,Nog 3 vergelijkingen nodig voor een cijfer,0,');
  expect(await csv([{ ...row(1, '', 7.5), anchoredGrade: 8 }, waiting])).toBe('Tekst 9,,,,,,,Nog 3 vergelijkingen nodig voor een cijfer,0,');
  expect(await csv([{ ...row(1, '', 7.5), place: { group: 0, doubt: [] } }, waiting])).toBe('Tekst 9,Nog 3 vergelijkingen nodig voor een cijfer,,0,');

  await exportToXLSX([waiting, row(1, '', 7.5)], 'Zonder vergelijking', 10);
  const buffer = await read(blob);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  expect([2, 3, 4, 5, 6].map(c => wb.worksheets[0].getRow(2).getCell(c).value)).toEqual([null, null, null, null, null]);
  await importResultsFromXLSX(new File([buffer], 'Zonder vergelijking_resultaten.xlsx'));
  expect(await db.scores.count()).toBe(1); // en na openen geen 7 uit het niets

  exportToPDF([row(1, '', 7.5), waiting], 'Verzonnen');
  expect(table.mock.calls[0][1].body[1]).toEqual(['Tekst 9', '–', '–', '–', 'Nog 3 vergelijkingen nodig voor een cijfer', '']);
});

it('geeft leerlingen opmerkingen en schrijfregels, en nooit een rang', () => {
  const student = (n: number, comments: string[]) => ({ anonymizedName: `Tekst ${n}`, grade: 7.5, label: 'Gemiddeld', comments: comments.map(text => ({ text })) });
  const students = [student(1, ['goede opbouw']), student(2, []), student(3, ['veel spelfouten'])];
  exportFeedbackPDF(students, 'Verzonnen', false, false);
  expect(saved.pages).toBe(2);
  expect(saved.pdf).toContain('goede opbouw');
  expect(saved.pdf.match(/Mijn volgende stap/g)).toHaveLength(2);
  expect(saved.pdf).not.toMatch(/Cijfer|Gemiddeld|rang /);

  exportFeedbackPDF(students, 'Verzonnen', false, true);
  expect(saved.pdf).toContain('Cijfer: 7,5     Gemiddeld');
  expect(saved.pdf).not.toContain('rang ');

  // Nog te weinig vergeleken: wel de opmerkingen, geen cijferregel
  exportFeedbackPDF([{ anonymizedName: 'Tekst 9', comments: [{ text: 'mooi slot' }] }], 'Verzonnen', false, true);
  expect(saved.pdf).toContain('mooi slot');
  expect(saved.pdf).not.toMatch(/Cijfer|undefined|NaN/);

  // Past het schrijfblok niet meer, dan staat de naam ook op het vervolgblad
  exportFeedbackPDF([student(4, Array.from({ length: 27 }, (_, i) => `opmerking ${i}`))], 'Verzonnen', false, false);
  expect(saved.pages).toBe(2);
  expect(saved.pdf.match(/\(Tekst 4\)/g)).toHaveLength(1);
});
