// @vitest-environment jsdom
// Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import ExcelJS from 'exceljs';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
// save schrijft in Node een bestand in de werkmap
const table = vi.hoisted(() => vi.fn());
const saved = vi.hoisted(() => ({ pdf: new ArrayBuffer(0), pages: 0 }));
vi.mock('jspdf-autotable', () => ({ default: table }));
vi.mock('jspdf', async (original) => {
  const { default: PDF } = await original<typeof import('jspdf')>();
  return { default: class extends PDF { save = (() => { saved.pdf = this.output('arraybuffer'); saved.pages = this.getNumberOfPages(); }) as never; } };
});
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { db } from '../db';
import { exportFeedbackPDF, exportToCSV, exportToPDF, exportToXLSX, type ExportData } from '../export';
import { FIVE_GROUPS, GROUPS } from '../groups';
import { importDataset, importResultsFromXLSX } from '../exportImport';
import { byStudent, studentLabel } from '../known-names';
import { useResultsData } from '@/hooks/use-results-data';

const row = (n: number, originalFilename: string, grade: number): ExportData => ({
  textId: n, anonymizedName: `Tekst ${n}`, originalFilename, rank: n, label: 'Gemiddeld', grade,
  theta: 1.23456, standardError: 0.7, reliability: 'Vaak genoeg vergeleken', judgementCount: 5,
});
const rows = [row(1, 'verzonnen, a.docx', 7.5), row(2, 'verzonnen-b.docx', 6)];

let blob: Blob;
beforeEach(() => {
  URL.createObjectURL = vi.fn((b: Blob) => { blob = b; return 'blob:x'; });
  URL.revokeObjectURL = vi.fn();
  vi.stubGlobal('fetch', async (url: string) => new Response(await readFile(`.${url}`))); // lettertypes van de pdf
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** De tekst zoals een lezer van de pdf die terugkrijgt, met de plek waar elke regel eindigt */
const pdfLines = async () => {
  const pdf = await getDocument({ data: new Uint8Array(saved.pdf.slice(0)), useSystemFonts: false }).promise;
  const pages = await Promise.all(Array.from({ length: pdf.numPages }, async (_, i) => (await (await pdf.getPage(i + 1)).getTextContent()).items));
  return pages.flat().flatMap(item => 'str' in item && item.str.trim() ? [{ text: item.str, right: item.transform[4] + item.width }] : []);
};
const pdfText = async () => (await pdfLines()).map(l => l.text).join('\n');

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
  const groups = rows.map((r, i) => ({ ...r, place: { names: GROUPS, group: i, doubt: i ? [0] : [] } }));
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

  const five = rows.map((r, i) => ({ ...r, place: { names: FIVE_GROUPS, group: 3 + i, doubt: i ? [3] : [2, 4] } }));
  exportToCSV(five, 'Verzonnen');
  expect(new TextDecoder().decode(await read(blob)).split('\n').slice(1)).toEqual([
    'Tekst 1,"verzonnen, a",Vierde groep,"Middelste, vierde of onderste groep",5,',
    'Tekst 2,verzonnen-b,Onderste groep,Vierde of onderste groep,5,',
  ]);
  await exportToXLSX(five, 'Verzonnen', 8);
  const fiveBook = new ExcelJS.Workbook();
  await fiveBook.xlsx.load(await read(blob));
  expect(fiveBook.getWorksheet('Uitleg')!.getCell('B1').value).toContain('vijf groepen');
});

const waiting: ExportData = { textId: 9, anonymizedName: 'Tekst 9', reliability: 'Nog 3 vergelijkingen nodig voor een cijfer', judgementCount: 0 };

it('geeft een tekst met te weinig vergelijkingen in geen enkel bestand een cijfer, rang, label of groep', async () => {
  await db.scores.clear();
  const csv = async (data: ExportData[]) => { exportToCSV(data, 'Verzonnen'); return new TextDecoder().decode(await read(blob)).split('\n').at(-1); };
  expect(await csv([row(1, '', 7.5), waiting])).toBe('Tekst 9,,,,,,Nog 3 vergelijkingen nodig voor een cijfer,0,');
  expect(await csv([{ ...row(1, '', 7.5), anchoredGrade: 8 }, waiting])).toBe('Tekst 9,,,,,,,Nog 3 vergelijkingen nodig voor een cijfer,0,');
  expect(await csv([{ ...row(1, '', 7.5), place: { names: GROUPS, group: 0, doubt: [] } }, waiting])).toBe('Tekst 9,Nog 3 vergelijkingen nodig voor een cijfer,,0,');

  await exportToXLSX([waiting, row(1, '', 7.5)], 'Zonder vergelijking', 10);
  const buffer = await read(blob);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  expect([2, 3, 4, 5, 6].map(c => wb.worksheets[0].getRow(2).getCell(c).value)).toEqual([null, null, null, null, null]);
  await importResultsFromXLSX(new File([buffer], 'Zonder vergelijking_resultaten.xlsx'));
  expect(await db.scores.count()).toBe(1); // en na openen geen 7 uit het niets

  await exportToPDF([row(1, '', 7.5), waiting], 'Verzonnen');
  expect(table.mock.calls[0][1].body[1]).toEqual(['Tekst 9', '–', '–', '–', 'Nog 3 vergelijkingen nodig voor een cijfer', '']);
});

it('geeft leerlingen opmerkingen en schrijflijnen, hoogstens een cijfer, en nooit een label of rang', async () => {
  const student = (n: number, comments: string[]) => ({ anonymizedName: `Tekst ${n}`, grade: 7.5, label: 'Gemiddeld', comments: comments.map(text => ({ text })) });
  const students = [student(1, ['goede opbouw']), student(2, []), student(3, ['veel spelfouten'])];
  await exportFeedbackPDF(students, 'Verzonnen', false, false);
  expect(saved.pages).toBe(2);
  const plain = await pdfText();
  expect(plain).toContain('goede opbouw');
  expect(plain.match(/Mijn volgende stap/g)).toHaveLength(2);
  expect(plain).not.toMatch(/Cijfer|Gemiddeld|rang /);

  await exportFeedbackPDF(students, 'Verzonnen', false, true);
  expect((await pdfLines()).filter(l => l.text.startsWith('Cijfer')).map(l => l.text)).toEqual(['Cijfer: 7,5', 'Cijfer: 7,5']);
  expect(await pdfText()).not.toMatch(/Gemiddeld|rang /);

  // Past het schrijfblok niet meer, dan staat de naam ook op het vervolgblad
  await exportFeedbackPDF([student(4, Array.from({ length: 27 }, (_, i) => `opmerking ${i}`))], 'Verzonnen', false, false);
  expect(saved.pages).toBe(2);
  expect((await pdfLines()).filter(l => l.text === 'Tekst 4')).toHaveLength(1);
});

it('zet uit een back-up hoogstens het cijfer op het blad, ook als daarin het label aanstond', async () => {
  const createdAt = '2025-01-01T12:00:00.000Z', ids = [1, 2, 3, 4, 5, 6];
  const leftovers = { showLabel: true, showLabels: true, feedbackLabel: true, showRank: true }; // verzonnen: de keuze is nooit bewaard
  const { assignmentId } = await importDataset(new File([JSON.stringify({
    assignment: { id: 1, title: 'Verzonnen', genre: 'Betoog', createdAt, updatedAt: createdAt, ...leftovers },
    texts: ids.map(id => ({ id, assignmentId: 1, content: `Verzonnen ${id}`, originalFilename: `v${id}.txt`, anonymizedName: `Tekst ${id}`, createdAt })),
    judgements: ids.flatMap(a => ids.filter(b => b > a).map(b => ({ assignmentId: 1, textAId: a, textBId: b, winner: 'A', raterId: 'rater-sam', commentA: 'goede opbouw', commentB: 'let op het slot', createdAt }))),
    assignmentMeta: { assignmentId: 1, ...leftovers },
  })], 'back-up.json'));
  const { result } = renderHook(() => useResultsData(), {
    wrapper: ({ children }: { children: ReactNode }) => createElement(MemoryRouter, { initialEntries: [`/results/${assignmentId}`] },
      createElement(Routes, null, createElement(Route, { path: '/results/:assignmentId', element: children }))),
  });
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.results[0]).toMatchObject({ rank: 1, label: 'Topgroep' }); // de docent houdt ze
  await result.current.handleExportFeedback(true, new Set());
  const lines = (await pdfLines()).map(l => l.text);
  expect(lines.filter(t => /^Cijfer: \d+(,\d)?$/.test(t))).toHaveLength(6);
  expect(lines.join('\n')).not.toMatch(/Topgroep|gemiddeld|label|rang |groep|%/i);

  await result.current.handleExportFeedback(false, new Set());
  expect(await pdfText()).not.toContain('Cijfer');
});

it('zet Turkse en Poolse namen goed op het blad, een lange naam binnen de bladzijde en geen "Handmatig toegevoegd"', async () => {
  const long = 'Maximiliaan-Alexander van der Verzonnen tot Bedachtenstein en Nergenshuizen op de Heuvel';
  const comments = [{ text: 'goed, Ayşe Yıldırım → verder' }];
  await exportFeedbackPDF([
    { anonymizedName: 'Łukasz Żółć', originalFilename: 'Handmatig toegevoegd', comments },
    { anonymizedName: long, originalFilename: `${long} ${long}.docx`, comments },
  ], 'Verzonnen', false, false);
  const lines = await pdfLines();
  const all = lines.map(l => l.text).join('\n');
  expect(all).toContain('Feedback: Łukasz Żółć');
  expect(all).toContain('goed, Ayşe Yıldırım → verder');
  expect(all).not.toContain('Handmatig');
  expect(Math.max(...lines.map(l => l.right))).toBeLessThan(560); // een A4 is 595 punten breed
});

it('laat de browser een regel met een emoji tekenen, want het lettertype kent die niet', async () => {
  const fillText = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ measureText: () => ({ width: 40 }), fillText } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==');
  await exportFeedbackPDF([{ anonymizedName: 'Tekst 1', comments: [{ text: 'mooi 😀' }, { text: 'sterk slot' }] }], 'Verzonnen', false, false);
  expect(fillText.mock.calls.map(c => c[0])).toEqual(['mooi 😀']);
  expect(await pdfText()).toContain('sterk slot');
});

it('zet de naam van de leerling voorop, ook in de volgorde, en "Tekst 2" als er geen naam is', async () => {
  const rows = [
    { anonymizedName: 'Tekst 1', originalFilename: 'Yara Verzonnen.docx' },
    { anonymizedName: 'Tekst 2', originalFilename: 'IMG_2031.jpg' },
    { anonymizedName: 'Tekst 3', originalFilename: 'Bo' }, // getypt
    { anonymizedName: 'Tekst 4', originalFilename: 'Handmatig toegevoegd' },
    { anonymizedName: 'Tekst 5', originalFilename: '' }, // van een collega
  ];
  expect(byStudent(rows).map(studentLabel)).toEqual(['Bo (Tekst 3)', 'Tekst 2 (IMG_2031)', 'Tekst 4 (Handmatig toegevoegd)', 'Tekst 5', 'Yara Verzonnen (Tekst 1)']);

  // Twee keer dezelfde naam: niet op volgorde van binnenkomst, want dat is de rang
  expect(byStudent([10, 2].map(n => ({ anonymizedName: `Tekst ${n}`, originalFilename: 'Noor.docx' }))).map(t => t.anonymizedName)).toEqual(['Tekst 2', 'Tekst 10']);

  await exportFeedbackPDF(rows.slice(0, 2).map(r => ({ ...r, comments: [{ text: 'sterk slot' }] })), 'Verzonnen', false, false);
  const lines = (await pdfLines()).map(l => l.text);
  expect(lines.slice(1, 3)).toEqual(['Feedback: Yara Verzonnen', 'Tekst 1']);
  expect(lines).toContain('Feedback: Tekst 2');
});
