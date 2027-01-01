// @vitest-environment jsdom
// Het bord voor de klas: alleen wat de docent koos, zonder namen of plaats in de uitslag. Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import Board from '@/pages/Board';
import Lesson from '@/pages/Lesson';
import { db } from '../db';
import { shuffle } from '../board';

const date = new Date(2025, 0, 1);

beforeAll(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
});
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  await db.assignments.add({ id: 1, title: 'Verzonnen opdracht', genre: 'Betoog', createdAt: date, updatedAt: date });
  await db.texts.bulkAdd(['Noor', 'Sem', 'Bilal', 'Fenna'].map((name, i) => ({
    id: i + 1, assignmentId: 1, content: `Verzonnen begin ${i + 1}. Groeten van ${name}.`, originalFilename: `${name}.docx`, anonymizedName: name, createdAt: date,
  })));
  await db.assignmentMeta.add({ assignmentId: 1, lessonPoint: 'Leg elk argument uit' });
});
afterEach(() => { cleanup(); sessionStorage.clear(); });

const open = (...paths: string[]) => {
  const router = createMemoryRouter([
    { path: '/les/:assignmentId', element: createElement(Lesson) },
    { path: '/bord', element: createElement(Board) },
    { path: '/bord/leeg', element: createElement(Board, { key: 'leeg', blank: true }) },
    { path: '/', element: createElement('p', null, 'Startscherm') },
  ], { initialEntries: paths });
  render(createElement(RouterProvider, { router }));
  return router;
};
const click = async (role: string, name: string | RegExp) => fireEvent.click(await screen.findByRole(role, { name }));
const NAMES = /Noor|Sem|Bilal|Fenna|Verzonnen opdracht/;

it('zet hooguit drie teksten zonder naam op het bord en komt via een leeg bord terug', async () => {
  const router = open('/les/1');
  for (const name of [/^Noor/, /^Sem/, /^Fenna/]) await click('checkbox', name);
  expect((screen.getByRole('checkbox', { name: /^Bilal/ }) as HTMLButtonElement).disabled).toBe(true);
  await click('button', 'Toon op het bord');

  await screen.findByRole('region', { name: 'Tekst C' });
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Leg elk argument uit');
  expect(screen.getByText('Wat werkt hier, en waarom?')).toBeTruthy();
  for (const i of [1, 2, 4]) expect(document.body.textContent).toContain(`Verzonnen begin ${i}. Groeten van [naam].`);
  expect(document.body.innerHTML).not.toMatch(NAMES);
  expect(sessionStorage.getItem('bord')).not.toMatch(NAMES);

  await click('button', 'Toon alleen tekst B');
  expect(screen.queryByRole('region', { name: 'Tekst A' })).toBeNull();

  await click('button', 'Sluit bord');
  await screen.findByText(/Zet eerst de beamer uit/);
  expect(router.state.location.pathname).toBe('/bord/leeg');
  expect(document.body.innerHTML).not.toMatch(/Noor|Sem|Verzonnen|argument/);
  await click('button', 'Terug naar je voorbereiding');
  expect((await screen.findAllByRole('checkbox', { checked: true }))).toHaveLength(3); // de keuze staat er nog
});

it('toont ook alleen het lespunt', async () => {
  open('/les/1');
  await click('button', 'Toon op het bord');
  await screen.findByText('Waar zie je dit in je eigen tekst?');
  expect(screen.queryByRole('region')).toBeNull();
});

it('waarschuwt bij een naam in de woorden voor het bord', async () => {
  open('/les/1');
  fireEvent.change(await screen.findByLabelText(/^Lespunt/), { target: { value: 'Kijk hoe Noor begint' } });
  await screen.findByText(/hierin lijkt een leerling te staan/);
});

it('toont zonder keuze een leeg bord, en na het verwijderen van de opdracht geen teksten', async () => {
  open('/bord');
  await click('button', 'Terug naar het startscherm');
  await screen.findByText('Startscherm');
  cleanup();
  sessionStorage.setItem('bord', JSON.stringify({ from: '/les/9', question: 'Wat werkt hier?', assignmentId: 9, texts: ['tekst:1'] }));
  open('/bord');
  await screen.findByText('Wat werkt hier?');
  await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
});

it('zet elke tekst even vaak op elke plek', () => {
  const first = Array.from({ length: 3000 }, () => shuffle(['a', 'b', 'c'])[0]);
  for (const x of ['a', 'b', 'c']) expect(first.filter(f => f === x).length / 3000).toBeCloseTo(1 / 3, 1);
});
