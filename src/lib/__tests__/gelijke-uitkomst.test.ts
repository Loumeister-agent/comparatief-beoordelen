// Gelijke rang en label, vaste cijfers tegen de rangorde en getypte getallen. Alle gegevens zijn verzonnen.
import { expect, it } from 'vitest';
import { calculateAnchoredGrades, findAnchorConflict } from '../anchor-grading';
import { calculateBradleyTerry } from '../bradley-terry';
import type { Judgement, Text } from '../db';
import { parseDecimal } from '../utils';

const texts = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1 }) as Text);
/** Elk paar één keer; winner bepaalt de uitkomst */
const all = (n: number, winner: (a: number, b: number) => Judgement['winner']) =>
  texts(n).flatMap(({ id: a }) => texts(n).filter(t => t.id! > a!).map(({ id: b }) =>
    ({ assignmentId: 1, textAId: a!, textBId: b!, winner: winner(a!, b!), createdAt: new Date(2025, 0, 1) })));
const fit = (n: number, judgements: Judgement[]) =>
  calculateBradleyTerry(texts(n), judgements).map(r => `${r.textId}: ${r.rank} ${r.label} ${r.grade}`);

it('geeft zes gelijke teksten dezelfde rang en hetzelfde label', () => {
  expect(new Set(fit(6, all(6, () => 'EQUAL')).map(r => r.slice(3)))).toEqual(new Set(['1 Gemiddeld 7']));
});

it('noemt vijf gelijke teksten onder één winnaar niet bovengemiddeld', () => {
  const [first, ...rest] = fit(6, all(6, (a, b) => a === 4 ? 'A' : b === 4 ? 'B' : 'EQUAL'));
  expect(first).toMatch(/^4: 1 Bovengemiddeld/);
  expect(new Set(rest.map(r => r.slice(3)))).toEqual(new Set(['2 Gemiddeld 6.5']));
});

it('slaat na een gedeelde plek rangen over', () => {
  // 2 en 3 zijn gelijk
  const results = calculateBradleyTerry(texts(4), all(4, (a, b) => a === 2 && b === 3 ? 'EQUAL' : 'A'));
  expect(results.map(r => r.rank)).toEqual([1, 2, 2, 4]);
  expect(results[1].label).toBe(results[2].label);
});

it('laat rang en label zonder gelijke stand zoals ze waren', () => {
  const results = calculateBradleyTerry(texts(10), all(10, () => 'A'));
  expect(results.map(r => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect(results.map(r => r.label)).toEqual(['Topgroep', ...Array(4).fill('Bovengemiddeld'), ...Array(4).fill('Gemiddeld'), 'Ondergemiddeld']);
});

it('waarschuwt als vaste cijfers tegen de rangorde ingaan, en zegt of alles omkeert', () => {
  const results = calculateBradleyTerry(texts(6), all(6, () => 'A'));
  const conflict = (...grades: [number, number][]) => {
    const found = findAnchorConflict(results, grades.map(([textId, grade]) => ({ textId, grade })));
    return found && [found.better.textId, found.worse.textId, found.reversed];
  };
  expect(conflict([1, 7.5])).toBeNull();
  expect(conflict([4, 6], [1, 8])).toBeNull();
  expect(conflict([1, 7], [4, 7])).toBeNull();
  expect(conflict([4, 8], [1, 7.5])).toEqual([1, 4, true]);
  expect(conflict([1, 9], [3, 6], [4, 6.5], [6, 4])).toEqual([3, 4, false]);
  expect(conflict([1, 7.5], [99, 8])).toBeNull(); // verwijderde tekst

  const grades = calculateAnchoredGrades(results, [{ textId: 1, grade: 7.5 }, { textId: 4, grade: 8 }], { scale: 1.2, sigma: 1, min: 1, max: 10 })!;
  expect(grades[5].anchoredGrade).toBeGreaterThan(grades[0].anchoredGrade);
});

it('leest een punt en een komma, en weigert de rest', () => {
  expect(['6.5', '6,5', ' 1.5 ', '7'].map(parseDecimal)).toEqual([6.5, 6.5, 1.5, 7]);
  expect(['', '6,', '1.234,5', '-1', 'zes', '1e1'].map(parseDecimal)).toEqual(Array(6).fill(NaN));
});
