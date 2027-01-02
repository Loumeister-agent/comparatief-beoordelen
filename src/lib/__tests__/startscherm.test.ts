// @vitest-environment jsdom
// Startscherm: lopend en afgerond werk uit elkaar, laatst gebruikt bovenaan. Alle teksten zijn verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from '@/pages/Dashboard';
import { db } from '../db';

beforeEach(async () => { localStorage.clear(); await db.delete(); await db.open(); });
afterEach(cleanup);

/** Vier teksten; alle zes de paren beoordeeld (klaar) of alleen het eerste */
async function add(title: string, done: boolean, created: Date, judged: Date) {
  const assignmentId = await db.assignments.add({ title, genre: 'Algemeen', comparisonsPerText: 3, createdAt: created, updatedAt: created });
  const ids: number[] = [];
  for (let i = 1; i <= 4; i++) ids.push(await db.texts.add({ assignmentId, content: `Verzonnen tekst ${i}`, originalFilename: '', anonymizedName: `Tekst ${i}`, createdAt: created }));
  const pairs = ids.flatMap((a, i) => ids.slice(i + 1).map(b => [a, b])).slice(0, done ? 6 : 1);
  for (const [a, b] of pairs) await db.judgements.add({ assignmentId, textAId: a, textBId: b, winner: 'A', raterId: 'sam', raterName: 'Sam', pairKey: `${a}-${b}`, createdAt: judged });
}
const titles = (group: string) => within(screen.getByRole('region', { name: group })).getAllByRole('heading', { level: 3 }).map(h => h.textContent);

it('zet lopend werk boven afgerond werk, met de laatst gebruikte opdracht eerst en de datum erbij', async () => {
  const day = (d: number) => new Date(2025, 2, d);
  await add('Oud maar net gebruikt', false, day(1), day(20));
  await add('Nieuwer gemaakt', false, day(5), day(6));
  await add('Afgerond', true, day(2), day(25));
  render(createElement(MemoryRouter, null, createElement(Dashboard)));
  await screen.findByRole('heading', { name: 'Nog bezig' });
  expect(titles('Nog bezig')).toEqual(['Oud maar net gebruikt', 'Nieuwer gemaakt']);
  expect(titles('Klaar')).toEqual(['Afgerond']);
  Element.prototype.scrollIntoView = () => {}; // kent jsdom niet
  fireEvent.click(screen.getByRole('button', { name: 'Naar klaar (1)' }));
  expect(document.activeElement?.textContent).toBe('Klaar');
  const done = within(screen.getByRole('region', { name: 'Klaar' }));
  done.getByText('Laatst vergeleken op 25 maart 2025');
  done.getByRole('button', { name: 'Resultaten' });
  expect(done.queryByRole('button', { name: 'Deel met collega' })).toBeNull();
  fireEvent.click(done.getByRole('button', { name: 'Meer' }));
  done.getByRole('button', { name: 'Deel met collega' });
});

it('laat de kopjes weg als alles nog loopt', async () => {
  await add('Een opdracht', false, new Date(2025, 2, 1), new Date(2025, 2, 1));
  render(createElement(MemoryRouter, null, createElement(Dashboard)));
  await screen.findByText('Een opdracht');
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
});

it('zegt het als zoeken niets vindt', async () => {
  for (let i = 1; i <= 4; i++) await add(`Opdracht ${i}`, false, new Date(2025, 2, i), new Date(2025, 2, i));
  render(createElement(MemoryRouter, null, createElement(Dashboard)));
  fireEvent.change(await screen.findByLabelText('Zoek opdracht'), { target: { value: 'gedicht' } });
  screen.getByText('Geen opdracht gevonden met "gedicht".');
});
