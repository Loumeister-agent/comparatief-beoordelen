// @vitest-environment jsdom
// De oefening met verzonnen teksten: van startscherm tot uitslag.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import Compare from '@/pages/Compare';
import Dashboard from '@/pages/Dashboard';
import Results from '@/pages/Results';
import { db } from '../db';
import { EXAMPLES, examplePairs, PER_TEXT, PRACTICE_TEXTS } from '../practice';

const app = (path: string) => render(createElement(MemoryRouter, { initialEntries: [path] }, createElement(Routes, null,
  createElement(Route, { path: '/', element: createElement(Dashboard) }),
  createElement(Route, { path: '/compare/:assignmentId', element: createElement(Compare) }),
  createElement(Route, { path: '/results/:assignmentId', element: createElement(Results) }))));

beforeAll(() => {
  window.scrollTo = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
});
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  localStorage.setItem('raterName', 'Sam');
});
afterEach(() => { cleanup(); localStorage.clear(); });

it('laat voor de docent precies zes keuzes over', () => {
  expect(PRACTICE_TEXTS.map(t => t.quality).sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
  expect(examplePairs()).toHaveLength(EXAMPLES);
  expect(new Set(examplePairs().map(({ a, b }) => [a, b].sort().join('-'))).size).toBe(EXAMPLES);
  expect((PRACTICE_TEXTS.length * PER_TEXT) / 2 - EXAMPLES).toBe(6);
});

it('beloont geen lengte: de langere tekst is ongeveer even vaak de betere als de zwakkere', () => {
  const words = PRACTICE_TEXTS.map(t => ({ q: t.quality, n: t.content.split(/\s+/).length }));
  const longerIsBetter = words.flatMap(a => words.filter(b => a.q > b.q && a.n > b.n)).length; // van de 66 paren
  expect(longerIsBetter).toBeGreaterThanOrEqual(24);
  expect(longerIsBetter).toBeLessThanOrEqual(33);
});

it('gaat van het startscherm in zes keuzes naar drie groepen, met uitleg en zonder back-upvoorstel', async () => {
  app('/');
  fireEvent.click(await screen.findByRole('button', { name: 'Probeer het met 12 verzonnen teksten' }));
  await screen.findByText('Oefening met verzonnen teksten');
  for (let i = 1; i <= 6; i++) {
    await waitFor(() => expect(screen.getAllByRole('button', { name: /is beter/ })[0]).toHaveProperty('disabled', false));
    fireEvent.keyDown(window, { key: 'a' });
    await waitFor(async () => expect(await db.judgements.count()).toBe(EXAMPLES + i));
  }
  await screen.findByText('Klaar: de eerste ronde zit erop');
  expect(screen.queryByText(/nog niet in een back-up/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Bekijk resultaten' }));
  await screen.findByText('Zo lees je deze uitslag');
  screen.getByText('Bovenste groep');
  // Doorgaan voor cijfers: nog 18 keuzes, en "Voorbeeld" telt nergens als collega
  await db.assignments.update((await db.assignments.toCollection().first())!.id!, { comparisonsPerText: 10 });
  expect(screen.queryByText(/^Beoordelaars/)).toBeNull();
  cleanup();
  app('/');
  await screen.findByText('Oefening: school later beginnen');
  await screen.findByText(/^Nog ca\. 18 keuzes, naar/);
  expect(screen.queryByText(/beoordelaars/)).toBeNull();
  expect(screen.queryByRole('button', { name: /12 verzonnen teksten/ })).toBeNull();
  expect(screen.queryByText(/nog niet in een back-up/)).toBeNull();
}, 15_000);
