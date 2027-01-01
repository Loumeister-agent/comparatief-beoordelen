// @vitest-environment jsdom
// De afspraak en het lespunt van de vorige ronde komen terug bij een nieuwe opdracht. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import Upload from '@/pages/Upload';
import { db } from '../db';

const add = (title: string, day: number, afspraak?: string, practice?: boolean) =>
  db.assignments.add({ title, genre: 'Betoog', afspraak, practice, createdAt: new Date(2026, 0, day), updatedAt: new Date(2026, 0, day) });
const upload = () => render(createElement(MemoryRouter, null, createElement(Upload)));
const button = () => screen.queryByRole('button', { name: 'Neem over als leerdoel' });

beforeAll(() => {
  window.scrollTo = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
});
beforeEach(() => Promise.all(db.tables.map(t => t.clear())));
afterEach(cleanup);

it('toont de nieuwste afspraak, niet die van de oefening, en zet haar in het leerdoel', async () => {
  await add('Oud', 1, 'eerst een stelling');
  await add('Nieuw', 2, 'elk argument een voorbeeld');
  await add('Later zonder', 3);
  await add('Oefening', 4, 'oefenafspraak', true);
  upload();
  fireEvent.click(await screen.findByRole('button', { name: 'Neem over als leerdoel' }));
  expect(screen.getByLabelText('Leerdoel')).toHaveProperty('value', 'elk argument een voorbeeld');
  expect(screen.getByText(/Overgenomen als leerdoel/)).toBeTruthy();
});

it('overschrijft een getypt leerdoel niet en toont niets zonder afspraak', async () => {
  await add('Nieuw', 2, 'elk argument een voorbeeld');
  upload();
  await screen.findByRole('button', { name: 'Neem over als leerdoel' });
  fireEvent.click(screen.getByRole('button', { name: /Leerdoel of genre toevoegen/ }));
  fireEvent.change(screen.getByLabelText('Leerdoel'), { target: { value: 'mijn eigen doel' } });
  expect(button()).toBeNull();
  expect(screen.getByText(/Dat blijft staan/)).toBeTruthy();
  cleanup();
  await db.assignments.clear();
  upload();
  await new Promise(r => setTimeout(r, 50));
  expect(button()).toBeNull();
});

it('brengt ook zonder afspraak het vorige lespunt terug, zonder namen uit die klas', async () => {
  await add('Oud', 1, 'eerst een stelling');
  const id = await add('Alleen', 2);
  await db.texts.add({ assignmentId: id, content: 'x', originalFilename: 'Noor Verzonnen.docx', anonymizedName: 'Tekst 1', createdAt: new Date() });
  await db.assignmentMeta.put({ assignmentId: id, lessonPoint: 'leg uit zoals Noor in tekst 1' });
  await db.assignmentMeta.put({ assignmentId: await add('Oefening', 3, undefined, true), lessonPoint: 'oefenpunt' });
  upload();
  fireEvent.click(await screen.findByRole('button', { name: 'Neem over als leerdoel' }));
  expect(screen.getByLabelText('Leerdoel')).toHaveProperty('value', 'leg uit zoals [naam] in [tekst]');
  expect(document.body.textContent).not.toMatch(/Noor|stelling|oefenpunt/);
});

it('toont afspraak en lespunt uit dezelfde ronde allebei, en je neemt er een over', async () => {
  await db.assignmentMeta.put({ assignmentId: await add('Samen', 1, 'eerst de bronnen'), lessonPoint: 'sluit sterk af' });
  upload();
  await screen.findByText('eerst de bronnen');
  fireEvent.click(screen.getAllByRole('button', { name: 'Neem over als leerdoel' })[1]);
  expect(screen.getByLabelText('Leerdoel')).toHaveProperty('value', 'sluit sterk af');
  expect(button()).toBeNull();
  expect(screen.getByText(/Overgenomen als leerdoel/)).toBeTruthy();
});
