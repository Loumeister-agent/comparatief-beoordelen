// @vitest-environment jsdom
// Een pdf met de hele klas: verdelen over leerlingen, aanpassen en opslaan. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import Upload from '@/pages/Upload';
import { db } from '../db';
import { inRouter } from './in-router';
import { everyPages, groupPages, regroup, toggleStart, usualSize } from '../split-scan';

const pages = vi.hoisted(() => ({ made: [] as Blob[] }));
vi.mock('../pdf', () => ({ readPdf: async () => pages.made }));

const sizes = (starts: boolean[]) => groupPages(starts, starts).map(g => g.length);

beforeEach(async () => {
  vi.stubGlobal('scrollTo', () => {});
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = () => {};
  localStorage.clear();
  await db.delete(); await db.open();
  pages.made = Array.from({ length: 7 }, (_, i) => new Blob([`blad ${i + 1}`], { type: 'image/jpeg' }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('schuift de bladen erna mee en laat de bladen ervoor staan', () => {
  const two = everyPages(8, 2);
  expect(sizes(two)).toEqual([2, 2, 2, 2]);
  const extra = toggleStart(two, 2, 2); // de eerste leerling schreef drie bladen
  expect(sizes(extra)).toEqual([3, 2, 2, 1]);
  expect(sizes(toggleStart(extra, 4, 2))).toEqual([3, 1, 2, 2]); // de tweede maar een
  expect(toggleStart(two, 0, 2)).toBe(two);
  expect(usualSize(extra)).toBe(2);
});

it('verdeelt een klasscan, onthoudt een aanpassing en bewaart per leerling de goede bladen', async () => {
  render(inRouter(createElement(Routes, null,
    createElement(Route, { path: '/upload', element: createElement(Upload) }),
    createElement(Route, { path: '*', element: createElement('p', null, 'vergelijken') })), ['/upload']).app);
  fireEvent.change(screen.getByLabelText('Titel'), { target: { value: 'Scan 3B' } });
  fireEvent.change(document.getElementById('file-upload')!, { target: { files: [new File(['x'], 'Gedichten 3B.pdf')] } });
  fireEvent.click(await screen.findByRole('button', { name: 'Verder: verdeel over leerlingen' }));
  fireEvent.click(screen.getByRole('button', { name: '2' }));
  fireEvent.click(screen.getByRole('button', { name: /^Leerling 2.*Blad 3$/ })); // leerling 1 heeft drie bladen
  fireEvent.click(screen.getByRole('button', { name: 'Verdeel over 3 leerlingen' }));
  await screen.findByText(/^3 teksten gekozen$/);

  fireEvent.click(screen.getByRole('button', { name: 'Verdeling aanpassen' }));
  expect(screen.getByRole('button', { name: '2' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: /^hoort erbij.*Blad 7$/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Verdeel over 4 leerlingen' }));

  fireEvent.click(await screen.findByRole('button', { name: 'Verder: namen afdekken' }));
  fireEvent.click(screen.getByLabelText('Bovenste strook afdekken')); // jsdom kan geen beeld verven
  fireEvent.change(screen.getByLabelText('Tekst 2'), { target: { value: 'Noor Vink' } });
  fireEvent.click(screen.getByRole('button', { name: 'Start met vergelijken' }));
  await screen.findByText('vergelijken');
  await waitFor(async () => expect(await db.texts.count()).toBe(4));
  const texts = await db.texts.toArray();
  expect(texts.map(t => t.pages!.length)).toEqual([3, 2, 1, 1]);
  expect(texts.map(t => t.anonymizedName)).toEqual(['Tekst 1', 'Tekst 2', 'Tekst 3', 'Tekst 4']);
  expect(texts[1].originalFilename).toBe('Noor Vink');
  expect(texts[3].originalFilename).toBe('Scan blad 7.pdf'); // later nog te benoemen in Leerlingbeheer
});

it('haalt bij opnieuw verdelen geen weggehaald blad terug en laat een foto bij haar blad', () => {
  const own = new Set(['1', '2', '3', '4', '5', '6']);
  const startsOf = (rows: string[][]) => rows.flatMap(row => row.filter(f => own.has(f)).map((_, i) => i === 0));
  for (const rows of [[['1', '3'], ['4'], ['5', '6']], [['foto', '1', '2'], ['3', 'foto 2', '4']]]) {
    expect(regroup(rows, own, startsOf(rows))).toEqual(rows); // niets veranderd is niets veranderd
  }
  expect(regroup([['a'], ['foto', '1', '2'], ['b'], ['3']], own, [true, true, false])).toEqual([['a'], ['foto', '1'], ['2', '3'], ['b']]);
});

it('koppelt een blad uit een scan bij nieuwe versies niet op nummer aan een leerling', async () => {
  const id = await db.assignments.add({ title: 'Ronde 1', genre: 'Betoog', numComparisons: 10, createdAt: new Date(), updatedAt: new Date() });
  for (const n of [1, 2, 3]) await db.texts.add({ assignmentId: id, content: `Verzonnen tekst ${n}`, originalFilename: `Scan blad ${n}.pdf`, anonymizedName: `Tekst ${n}`, createdAt: new Date() });
  pages.made = pages.made.slice(0, 3);
  render(inRouter(createElement(Routes, null,
    createElement(Route, { path: '/upload/:assignmentId', element: createElement(Upload) })), [`/upload/${id}?nieuw`]).app);
  await screen.findByText(/Nieuwe versies bij Ronde 1/);
  fireEvent.change(document.getElementById('file-upload')!, { target: { files: [new File(['x'], 'scan.pdf')] } });
  fireEvent.click(await screen.findByRole('button', { name: /^Verdeel over leerlingen/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Verdeel over 3 leerlingen' }));
  await screen.findByText(/^3 teksten gekozen/);
  expect(screen.getAllByText('Kies de leerling')).toHaveLength(3);
});

it('vraagt naar de klas bij elke onverdeelde pdf, maakt een tik ongedaan en vraagt voor het weggaan', async () => {
  const { router, app } = inRouter(createElement(Routes, null,
    createElement(Route, { path: '/upload', element: createElement(Upload) }),
    createElement(Route, { path: '/', element: createElement('p', null, 'startscherm') })), ['/', '/upload']);
  const ask = vi.fn(() => false);
  vi.stubGlobal('confirm', ask);
  render(app);
  fireEvent.change(document.getElementById('file-upload')!, { target: { files: [new File(['x'], 'klas.pdf'), new File(['y'], 'los.pdf')] } });
  await waitFor(() => expect(screen.getAllByRole('button', { name: /^Verdeel over leerlingen/ })).toHaveLength(2));
  fireEvent.click(screen.getByRole('button', { name: 'Verdeel over leerlingen: klas.pdf' }));

  const undo = screen.getByRole('button', { name: 'Maak ongedaan' }) as HTMLButtonElement;
  const shown = () => sizes(screen.getAllByRole('button', { name: /Blad \d$/ }).map(b => b.getAttribute('aria-pressed') === 'true'));
  fireEvent.click(screen.getByRole('button', { name: '1' })); // stond al zo: geen stap
  expect(undo.disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: '2' }));
  fireEvent.click(screen.getByRole('button', { name: /Blad 6$/ })); // een correctie achteraan
  expect(shown()).toEqual([2, 2, 1, 2]);
  fireEvent.click(screen.getByRole('button', { name: /Blad 3$/ })); // en daarna een tik vooraan
  expect(shown()).toEqual([3, 2, 2]);
  fireEvent.click(undo);
  expect(shown()).toEqual([2, 2, 1, 2]);
  fireEvent.click(undo);
  fireEvent.click(undo);
  expect(shown()).toEqual([1, 1, 1, 1, 1, 1, 1]);

  await act(() => router.navigate(-1));
  expect(ask).toHaveBeenCalledOnce();
  expect(screen.getByText('Waar begint elke leerling?')).toBeTruthy(); // alles staat er nog
  ask.mockReturnValue(true);
  await act(() => router.navigate(-1));
  await screen.findByText('startscherm');
});
