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
import { calculateAnchoredGrades, gradeCurve, gradeError, findFlatAnchors, sameGradeNote } from '../anchor-grading';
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
  for (const [value, message] of [['9,5', /lager zijn dan/], ['0', /van 1 tot en met 10/], ['', /van 1 tot en met 10/], ['4,55', /rondt af op 0,1/]] as const) {
    fill('Laagste', value);
    await screen.findByText(message);
  }
  expect(await band()).toEqual({ low: 4, high: 9 });
});

it('rondt de grenzen mee af, zodat geen cijfer erbuiten komt', async () => {
  await setup({ gradeBand: { low: 4.4, high: 8.6 } });
  fireEvent.click(screen.getByRole('button', { name: '1' }));
  await waitFor(() => expect(ends()).toEqual([4, 9]));
  expect(await db.assignmentMeta.get(1)).toMatchObject({ gradeBand: { low: 4.4, high: 8.6 }, gradeRounding: 1 });
});

it('bewaart alleen de afronding als de docent geen grenzen koos', async () => {
  await setup();
  fireEvent.click(screen.getByRole('button', { name: '0,5' }));
  await waitFor(async () => expect((await db.assignmentMeta.get(1))?.gradeRounding).toBe(0.5));
  expect(await band()).toBeUndefined();
});

it('onthoudt de gekozen grens als je anders afrondt en weer terug', async () => {
  await setup({ gradeBand: { low: 5.5, high: 9 } });
  fireEvent.click(screen.getByRole('button', { name: '1' }));
  await waitFor(() => expect([field('Laagste').value, ...ends()]).toEqual(['6,0', 6, 9]));
  fill('Hoogste', '10'); // de andere grens aanpassen laat de 5,5 staan
  await waitFor(() => expect(ends()).toEqual([6, 10]));
  fireEvent.click(screen.getByRole('button', { name: '0,1' }));
  await waitFor(() => expect([field('Laagste').value, ...ends()]).toEqual(['5,5', 5.5, 10]));
});

it('bewaart de cijfers die er al stonden als de docent ze zelf intypt', async () => {
  await setup();
  const [low, high] = ends();
  fill('Laagste', `${low}`); // een punt in plaats van een komma: hetzelfde cijfer, wel getypt
  await waitFor(async () => expect(await band()).toEqual({ low, high }));
});

const band59 = { scale: 1, sigma: 1, min: 5, max: 9, band: { low: 5, high: 9 } };
const class12 = Array.from({ length: 12 }, (_, i) => ({ textId: i + 1, theta: (5.5 - i) / 2 })); // tekst 1 is de sterkste
const graded = (...anchors: [number, number][]) => calculateAnchoredGrades(class12, anchors.map(([textId, grade]) => ({ textId, grade })), band59)!.map(r => r.anchoredGrade);

it('verdeelt de cijfers tussen de grenzen en de vaste cijfers, zonder de halve klas gelijk te zetten', () => {
  const grades = graded([1, 8], [6, 6]);
  expect([grades[0], grades[5], grades[11]]).toEqual([8, 6, 5]);
  expect(new Set(grades).size).toBe(12);
  expect(grades).toEqual([...grades].sort((a, b) => b - a));
});

it('geeft een betere tekst nooit een lager cijfer, ook als vaste cijfers tegen de rangorde in gaan', () => {
  const grades = graded([3, 6], [9, 8], [6, 7]);
  expect([grades[2], grades[5], grades[8]]).toEqual([7, 7, 7]);
  expect(grades).toEqual([...grades].sort((a, b) => b - a));
  expect([grades[0], grades[11]]).toEqual([9, 5]);
});

it('laat een vast cijfer buiten de grenzen toe en telt wie daardoor gelijk uitkomt', () => {
  const grades = graded([10, 4.5]);
  expect(grades.slice(9)).toEqual([4.5, 4.5, 4.5]);
  expect(grades[0]).toBe(9);
  const note = (textId: number, grade: number) => sameGradeNote(class12, [{ textId, grade }], band59);
  expect(note(10, 4.5)).toBe(' 3 teksten krijgen een 4,5. Kies een lager laagste cijfer, dan blijft er verschil.');
  expect(note(12, 9)).toBe(' 12 teksten krijgen een 9,0. Kies een hoger hoogste cijfer, dan blijft er verschil.');
  expect(note(6, 6)).toBe('');
});

it('maakt een tekst op een vlak stuk niet zekerder, en laat de veeg op een rechte lijn zoals hij was', () => {
  const one = { theta: -2.75, standardError: 0.5 };
  const flat = gradeCurve(class12, [{ textId: 10, grade: 4.5 }], band59);
  expect(gradeError(flat, one, class12)).toBeCloseTo((4.5 / 5.5) * 0.5);
  const straight = gradeCurve(class12, [{ textId: 1, grade: 8 }], { scale: 1.2, sigma: 1.5 });
  expect(gradeError(straight, one, class12)).toBeCloseTo((1.2 / 1.5) * 0.5);
});

it('telt mee wat door het afronden gelijk wordt, en raadt een ruimere grens alleen aan als die helpt', () => {
  const note = (anchors: [number, number][], rounding?: number) => sameGradeNote(class12, anchors.map(([textId, grade]) => ({ textId, grade })), { ...band59, rounding });
  const whole = graded([10, 5]).filter(g => Math.round(g) === 5).length;
  expect(whole).toBeGreaterThan(3);
  expect(note([[10, 5]], 1)).toBe(` ${whole} teksten krijgen een 5,0. Kies een lager laagste cijfer, dan blijft er verschil.`);
  expect(note([[1, 8], [4, 8]])).toBe(' 4 teksten krijgen een 8,0.');
});

it('meldt dat iedereen hetzelfde cijfer krijgt als de uiteinden gelijk vaststaan', () => {
  const ranked = class12.map(r => ({ ...r, rank: r.textId }));
  const flat = (...anchors: [number, number][]) => findFlatAnchors(ranked, anchors.map(([textId, grade]) => ({ textId, grade })), band59.band);
  expect(flat([1, 7], [12, 7])).toEqual({ sameRank: false });
  expect(flat([4, 7], [6, 7])).toBeNull();
});

it('rekt de veeg niet op als een vast cijfer vlak naast de zwakste tekst ligt', () => {
  const close = [2.75, 1, 0, -2.7, -2.75].map((theta, i) => ({ textId: i + 1, theta }));
  const curve = gradeCurve(close, [{ textId: 4, grade: 6 }], band59);
  expect(curve(-5)).toBe(5);
  expect(gradeError(curve, { theta: -2.75, standardError: 0.6 }, close)).toBeLessThan(1);
});

it('zet een onvoldoende vast onder het gekozen laagste cijfer en zegt vooraf wat er gebeurt', async () => {
  await setup({ gradeBand: { low: 6, high: 9 } });
  fireEvent.click(screen.getByRole('button', { name: 'Cijfer vastzetten voor Tekst 9 (v9)' }));
  fireEvent.change(await screen.findByLabelText('Cijfer voor Tekst 9 (v9)'), { target: { value: '5,2' } });
  screen.getByText(/lopen dan van 5,2 tot 9,0\. Je koos zelf 6,0 tot 9,0, maar een vast cijfer gaat voor\./);
  screen.getByText(/^\d teksten krijgen een 5,2\. Kies bij de resultaten een lager laagste cijfer/);
  fireEvent.click(screen.getByText('Opslaan'));
  await waitFor(() => expect(ends()).toEqual([5.2, 9]));
  screen.getByText(/^Je vaste cijfers gaan voor: de cijfers lopen nu van 5,2 tot 9,0\. \d teksten krijgen een 5,2/);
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
  await waitFor(async () => expect(await db.assignmentMeta.get(1)).toMatchObject({ gradeBand: { low: 4, high: 9 }, gradeRounding: 0.1 }));
  await waitFor(() => expect([screen.getByRole('button', { name: '0,1' }).ariaPressed, field('Hoogste').value, ...ends()]).toEqual(['true', '9,0', 4, 9]));
});
