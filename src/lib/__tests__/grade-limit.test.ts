// @vitest-environment jsdom
// De grens voldoende/onvoldoende: welke teksten je leest, en dat kijken niets verandert. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import GradeLimit from '@/pages/GradeLimit';
import Results from '@/pages/Results';
import { db } from '../db';
import { previewAnchor } from '../anchor-grading';
import { nextAtLimit } from '../grade-limit';

const text = (textId: number, exact: number, error = 0.3, grade = exact) => ({ textId, grade, exact, error });

it('kiest eerst de dichtstbijzijnde tekst aan elke kant, daarna alleen nog twijfelgevallen', () => {
  const texts = [text(1, 8), text(2, 6.1), text(3, 5.5), text(4, 5.2), text(5, 5), text(6, 4.9, 0.7), text(7, 3)];
  expect(nextAtLimit(texts, 5.5, [])).toEqual([4, 3]); // precies op de grens telt als erboven
  expect(nextAtLimit(texts, 5.5, [4, 3])).toEqual([6, 3]); // tekst 5 en 2 kunnen niet over de grens; tekst 3 komt terug om mee te vergelijken
  expect(nextAtLimit(texts, 5.5, [4, 3, 6])).toBeNull();
});

it('geeft ook zonder tekst vlak bij de grens of aan een kant twee teksten', () => {
  expect(nextAtLimit([text(1, 9), text(2, 3)], 5.5, [])).toEqual([2, 1]);
  expect(nextAtLimit([text(1, 9), text(2, 8), text(3, 7)], 5.5, [])).toEqual([3, 2]);
  expect(nextAtLimit([text(1, 9)], 5.5, [])).toBeNull();
});

it('kijkt bij afgeronde cijfers naar het cijfer ervoor', () => {
  const whole = [6.45, 6.2, 5.55, 5.45, 5.1].map((exact, i) => text(i + 1, exact, 0.45, Math.round(exact)));
  expect(nextAtLimit(whole, 5.5, [])).toEqual([4, 3]);
  expect(nextAtLimit(whole, 5.5, [4, 3])).toEqual([5, 3]);
});

it('waarschuwt als een tweede vast cijfer vlak bij het eerste alles oprekt', () => {
  const results = [2, 1, 0.1, 0, -1, -2].map((theta, i) => ({ textId: i + 1, theta }));
  const grading = { scale: 1.2, sigma: 1.3, min: 1, max: 10 };
  expect(previewAnchor(results, [], { textId: 3, grade: 5.5 }, grading)?.stretched).toBe(false); // alleen schuiven
  expect(previewAnchor(results, [{ textId: 4, grade: 5 }], { textId: 3, grade: 6 }, grading)).toEqual({ low: 1, high: 10, stretched: true });
  expect(previewAnchor(results, [{ textId: 2, grade: 6 }], { textId: 5, grade: 7.8 }, grading)?.stretched).toBe(true); // omgekeerd
});

beforeAll(() => {
  window.scrollTo = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
});
beforeEach(async () => { await Promise.all(db.tables.map(t => t.clear())); });
afterEach(cleanup);

/** n teksten, elk paar vergeleken: gemiddeld n - 1 keer. Oudere opdracht zonder keuze, dus altijd cijfers */
const setup = async (n: number) => {
  const createdAt = new Date(2025, 0, 1);
  await db.assignments.add({ id: 1, title: 'Verzonnen', genre: 'Betoog', createdAt, updatedAt: createdAt });
  await db.texts.bulkAdd(Array.from({ length: n }, (_, i) => ({ id: i + 1, assignmentId: 1, content: `Verzonnen ${i + 1}`, originalFilename: `v${i + 1}.txt`, anonymizedName: `Tekst ${i + 1}`, createdAt })));
  for (let a = 1; a <= n; a++) for (let b = a + 1; b <= n; b++) {
    await db.judgements.add({ assignmentId: 1, textAId: a, textBId: b, winner: (a + b) % 5 ? 'A' : 'B', raterId: 'rater-sam', createdAt });
  }
};
const open = (path: string) => render(createElement(MemoryRouter, { initialEntries: [path] }, createElement(Routes, null,
  createElement(Route, { path: '/results/:assignmentId', element: createElement(Results) }),
  createElement(Route, { path: '/grens/:assignmentId', element: createElement(GradeLimit) }))));

it('zet een cijfer vast vanaf de grens en verandert zelf niets', async () => {
  await setup(12);
  open('/results/1');
  fireEvent.click(await screen.findByRole('button', { name: /^Bekijk de grens/ }));
  await screen.findByText('Past het cijfer bij wat je leest?');
  expect(screen.getAllByText(/Waarschijnlijk \d,\d tot \d,\d/)).toHaveLength(2);
  expect((await db.assignmentMeta.get(1))?.anchors ?? []).toEqual([]);

  const field = screen.getByLabelText('Grens');
  for (const value of ['6', '6,', '6,5', '5,5']) fireEvent.change(field, { target: { value } });
  expect(screen.getByLabelText('Grens')).toBe(field); // nog hetzelfde veld, dus de cursor blijft staan

  fireEvent.click(screen.getAllByRole('button', { name: /^Cijfer vastzetten/ })[0]);
  fireEvent.change(await screen.findByLabelText(/^Cijfer voor/), { target: { value: '4,5' } });
  expect(screen.getByText(/^De cijfers lopen dan van/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
  await screen.findByText('Vastgezet op 4,5'); // het paar blijft staan, ook als een andere tekst nu dichter bij 5,5 ligt
  await waitFor(async () => expect((await db.assignmentMeta.get(1))?.anchors).toMatchObject([{ grade: 4.5 }]));
});

it('biedt de grens niet aan onder gemiddeld 10 vergelijkingen', async () => {
  await setup(10);
  open('/results/1');
  await screen.findByText('Rangorde');
  expect(screen.queryByRole('button', { name: /^Bekijk de grens/ })).toBeNull();
  cleanup();
  open('/grens/1');
  await screen.findByText(/nog te weinig vergeleken/);
});
