// @vitest-environment jsdom
// "Stuur terug" en het openen van de link op het scherm. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';
import { createElement } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { SendBackDialog } from '@/components/SendBackDialog';
import Dashboard from '@/pages/Dashboard';
import { makeChoicesLink, isPastedLink } from '../choices-link';
import { db, type Judgement } from '../db';

const date = (i: number) => new Date(2026, 0, 5, 9, i);
const setup = async (extra: Partial<Judgement> = {}) => {
  await db.assignments.add({ id: 1, title: 'Verzonnen', genre: 'Betoog', createdAt: date(0), updatedAt: date(0) });
  await db.texts.bulkAdd([1, 2, 3].map(id => ({ id, assignmentId: 1, content: `Verzonnen ${id}`, originalFilename: '', anonymizedName: `Tekst ${id}`, createdAt: date(0) })));
  await db.judgements.bulkAdd([[1, 2], [2, 3]].map(([textAId, textBId], i): Judgement =>
    ({ assignmentId: 1, textAId, textBId, winner: 'A', raterId: 'rater-robin', raterName: 'Robin', createdAt: date(i + 1), ...extra })));
};
const Here = () => createElement('output', null, `hash:${useLocation().hash}`);
const openLink = (link: string) => render(createElement(MemoryRouter, { initialEntries: [`/${new URL(link).hash}`] }, createElement(Dashboard), createElement(Here)));

beforeAll(() => {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  // jsdom kent File.text niet
  File.prototype.text ??= function (this: File) { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsText(this); }); };
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
});
beforeEach(async () => { await Promise.all(db.tables.map(t => t.clear())); await setup(); });
afterEach(() => { cleanup(); localStorage.clear(); });

it('voegt pas toe na een klik, en zegt daarna dat alles er al staat', async () => {
  const { link } = (await makeChoicesLink(1)) as { link: string };
  await db.judgements.clear();
  openLink(link);
  await screen.findByText('2 oordelen toevoegen aan "Verzonnen"?');
  expect(await db.judgements.count()).toBe(0);
  fireEvent.click(screen.getByRole('button', { name: 'Voeg toe' }));
  await waitFor(() => expect(screen.getByText('hash:')).toBeTruthy());
  expect(await db.judgements.count()).toBe(2);
  cleanup();
  openLink(link);
  await screen.findByText('Deze oordelen staan er al');
});

it('legt uit wat er mis is bij een andere opdracht en een afgebroken link', async () => {
  const { link } = (await makeChoicesLink(1)) as { link: string };
  await db.texts.clear();
  openLink(link);
  await screen.findByText('Deze teksten staan hier niet');
  screen.getByText(/op een ander webadres van deze app\?.*"Maak bestand"/);
  cleanup();
  openLink(link.slice(0, -2));
  await screen.findByText('Deze link klopt niet');
  expect(await db.judgements.count()).toBe(2);
});

it('houdt het bestand als uitweg, ook als er geen link kan', async () => {
  const onFile = vi.fn();
  const show = () => render(createElement(SendBackDialog, { assignmentId: 1, onClose() {}, onFile }));
  show();
  await screen.findByText(/de keuzes en de naam van Robin/);
  cleanup();
  await db.judgements.toCollection().modify({ isFinal: true });
  show();
  await screen.findByText(/passen niet in een link/);
  expect(screen.queryByRole('button', { name: 'Kopieer link' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Maak bestand' }));
  expect(onFile).toHaveBeenCalledWith(1);
});

it('zegt bij papier uit een oud deelbestand dat opnieuw delen helpt', async () => {
  await db.texts.toCollection().modify({ content: '' });
  render(createElement(SendBackDialog, { assignmentId: 1, onClose() {}, onFile() {} }));
  await screen.findByText(/Deelt je collega de opdracht opnieuw/);
  expect(screen.getByRole('button', { name: 'Maak bestand' })).toBeTruthy();
});

it('herkent een link die in een open tabblad is geplakt, maar geen voetnoot of stap van de router', async () => {
  const { hash } = new URL(((await makeChoicesLink(1)) as { link: string }).link);
  window.history.replaceState(null, '', hash);
  expect(isPastedLink()).toBe(true);
  window.history.replaceState({ idx: 0 }, '', hash);
  expect(isPastedLink()).toBe(false);
  window.history.replaceState(null, '', '#footnote-2');
  expect(isPastedLink()).toBe(false);
  window.history.replaceState(null, '', '/');
});
