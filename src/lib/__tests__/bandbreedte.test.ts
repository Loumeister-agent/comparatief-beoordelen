// @vitest-environment jsdom
// Laagste en hoogste cijfer: wat de docent instelt, ziet en terugdraait. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import GradeLimit from '@/pages/GradeLimit';
import Results from '@/pages/Results';
import { type AssignmentMeta, db } from '../db';
import { bandGrading } from '../grade-band';

beforeAll(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
});
beforeEach(async () => { await Promise.all(db.tables.map(t => t.clear())); });
afterEach(cleanup);

const setup = async (meta?: Partial<AssignmentMeta>, winner = (a: number, b: number): 'A' | 'B' | 'EQUAL' => (a + b) % 5 ? 'A' : 'B') => {
  const createdAt = new Date(2025, 0, 1);
  await db.assignments.add({ id: 1, title: 'Verzonnen', genre: 'Betoog', createdAt, updatedAt: createdAt });
  await db.texts.bulkAdd(Array.from({ length: 12 }, (_, i) => ({ id: i + 1, assignmentId: 1, content: `Verzonnen ${i + 1}`, originalFilename: `v${i + 1}.txt`, anonymizedName: `Tekst ${i + 1}`, createdAt })));
  for (let a = 1; a <= 12; a++) for (let b = a + 1; b <= 12; b++) await db.judgements.add({ assignmentId: 1, textAId: a, textBId: b, winner: winner(a, b), raterId: 'rater-sam', createdAt });
  if (meta) await db.assignmentMeta.add({ assignmentId: 1, ...meta });
  render(createElement(MemoryRouter, { initialEntries: ['/results/1'] }, createElement(Routes, null,
    createElement(Route, { path: '/results/:assignmentId', element: createElement(Results) }),
    createElement(Route, { path: '/grens/:assignmentId', element: createElement(GradeLimit) }))));
  await screen.findByText('Rangorde');
};
const field = (name: 'Laagste' | 'Hoogste') => screen.getByLabelText<HTMLInputElement>(`${name} cijfer`);
const fill = (name: 'Laagste' | 'Hoogste', value: string) => { fireEvent.change(field(name), { target: { value } }); fireEvent.blur(field(name)); };
/** Van hoog naar laag, zoals op de cijferlijn: het geijkte cijfer als dat er is */
const grades = () => screen.getAllByLabelText(/, cijfer \d/).map(b => Number(b.getAttribute('aria-label')!.split('cijfer ')[1].replace(',', '.')));
const ends = () => [Math.min(...grades()), Math.max(...grades())];
const band = async () => (await db.assignmentMeta.get(1))?.gradeBand;

it('geeft de zwakste het laagste en de sterkste het hoogste cijfer, en de rest naar verhouding', () => {
  const { base, scale, min, max } = bandGrading([2, 0.5, -2.5], 2, { low: 4, high: 9 });
  expect([2, 0.5, -2.5].map(theta => base + (scale / 2) * theta)).toEqual([9, expect.closeTo(7.33, 2), 4]);
  expect([min, max]).toEqual([4, 9]);
  expect(bandGrading([0, 0], 1e-6, { low: 4, high: 9 })).toMatchObject({ base: 6.5, scale: 0 });
});

it('toont de bandbreedte van nu, past hem meteen aan en zet hem precies terug', async () => {
  await setup({ gradeBase: 6.5, gradeScale: 1.5 }); // een oude opdracht met een eigen basiscijfer
  const before = grades();
  expect(before.reduce((a, b) => a + b) / 12).toBeCloseTo(6.5, 0);
  expect([field('Laagste').value, field('Hoogste').value].map(v => Number(v.replace(',', '.')))).toEqual(ends());
  fireEvent.blur(field('Laagste')); // alleen kijken verandert niets
  expect(await band()).toBeUndefined();

  fill('Laagste', '4');
  fill('Hoogste', '9.5');
  await waitFor(() => expect(ends()).toEqual([4, 9.5]));
  expect(await band()).toEqual({ low: 4, high: 9.5 });
  await waitFor(() => expect(field('Hoogste').value).toBe('9,5'));
  expect(grades()).toEqual([...grades()].sort((a, b) => b - a));
  screen.getByText(/de zwakste tekst krijgt een 4,0 en de sterkste een 9,5/);

  fireEvent.click(screen.getByText('Terug naar automatisch'));
  await waitFor(() => expect(grades()).toEqual(before));
});

it('weigert grenzen die niet kunnen en bewaart dan niets', async () => {
  await setup({ gradeBand: { low: 4, high: 9 }, anchors: [{ textId: 6, grade: 6 }] });
  for (const [value, message] of [['9,5', /lager zijn dan/], ['0', /van 1 tot en met 10/], ['', /van 1 tot en met 10/], ['4,55', /rondt af op 0,1/], ['6,5', /vastgezet op 6,0/]] as const) {
    fill('Laagste', value);
    await screen.findByText(message);
  }
  expect(await band()).toEqual({ low: 4, high: 9 });
});

it('rondt de grenzen mee af, zodat geen cijfer erbuiten komt', async () => {
  await setup({ gradeBand: { low: 4.4, high: 8.6 } });
  fireEvent.click(screen.getByRole('button', { name: '1' }));
  await waitFor(() => expect(ends()).toEqual([4, 9]));
  expect(await db.assignmentMeta.get(1)).toMatchObject({ gradeBand: { low: 4, high: 9 }, gradeRounding: 1 });
});

it('bewaart alleen de afronding als de docent geen grenzen koos', async () => {
  await setup();
  fireEvent.click(screen.getByRole('button', { name: '0,5' }));
  await waitFor(async () => expect((await db.assignmentMeta.get(1))?.gradeRounding).toBe(0.5));
  expect(await band()).toBeUndefined();
});

it('laat een vast cijfer voorgaan, houdt alles binnen de grenzen en zegt van waar tot waar', async () => {
  await setup({ gradeBand: { low: 4, high: 9 }, anchors: [{ textId: 1, grade: 7 }] });
  const [low, high] = ends();
  expect(low).toBe(4);
  expect(high).toBeLessThan(9);
  const lowest = grades().filter(g => g === 4).length;
  expect(lowest).toBeGreaterThan(1);
  screen.getByText(`Je vaste cijfers gaan voor: de cijfers lopen nu van 4,0 tot ${high.toFixed(1).replace('.', ',')}. ${lowest} teksten krijgen een 4,0.`);
});

it('geeft gelijke teksten het midden', async () => {
  await setup({ gradeBand: { low: 4, high: 9 } }, () => 'EQUAL');
  expect(ends()).toEqual([6.5, 6.5]);
  screen.getByText(/staan nog gelijk/);
});

it('houdt 5,5 als grens, ook als alle cijfers erboven liggen', async () => {
  await setup({ gradeBand: { low: 6, high: 9 } });
  fireEvent.click(screen.getByText(/^Bekijk de grens/));
  await screen.findByText(/Alle teksten staan op of boven 5,5/);
  fireEvent.change(screen.getByLabelText('Grens'), { target: { value: '7' } });
  fireEvent.change(screen.getByLabelText('Grens'), { target: { value: '5,5' } });
  await screen.findByText(/Alle teksten staan op of boven 5,5/);
});

it('zet het net getypte cijfer ook in een download waar je meteen op klikt', async () => {
  let blob: Blob | undefined;
  URL.createObjectURL = vi.fn(b => { blob = b as Blob; return 'blob:x'; });
  URL.revokeObjectURL = vi.fn();
  await setup();
  fireEvent.click(screen.getByText('Meer'));
  fill('Hoogste', '9,7');
  fireEvent.click(screen.getByText('Download CSV'));
  await waitFor(() => expect(blob).toBeTruthy());
  const csv = await new Promise<string>(ok => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsText(blob!); });
  expect(csv).toContain('"9,7"');
});

it('bewaart bij snel achter elkaar aanpassen de laatste keuze', async () => {
  await setup({ gradeBand: { low: 4, high: 9 } });
  fill('Hoogste', '8');
  fill('Hoogste', '9');
  fireEvent.click(screen.getByRole('button', { name: '0,5' }));
  fireEvent.click(screen.getByRole('button', { name: '0,1' }));
  await waitFor(() => expect(ends()).toEqual([4, 9]));
  await new Promise(ok => setTimeout(ok, 300)); // ook na alle herladingen
  expect(await db.assignmentMeta.get(1)).toMatchObject({ gradeBand: { low: 4, high: 9 }, gradeRounding: 0.1 });
  expect([field('Hoogste').value, ...ends()]).toEqual(['9,0', 4, 9]);
});
