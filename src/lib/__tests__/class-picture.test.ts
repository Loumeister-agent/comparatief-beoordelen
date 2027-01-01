// @vitest-environment jsdom
// Klasbeeld: opmerkingen per groep zonder namen, en het gekozen lespunt. Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import ClassPicture from '@/pages/ClassPicture';
import { classPicture } from '../class-picture';
import { db, type Judgement } from '../db';
import type { ExportData } from '../export';
import { exportDataset, importDataset } from '../exportImport';

beforeAll(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
});
beforeEach(() => Promise.all(db.tables.map(t => t.clear())));
afterEach(cleanup);

it('verdeelt over drie groepen, dekt namen af en telt per tekst', () => {
  const results = [1, 2, 3, 4, 5, 6].map((n): ExportData => ({
    textId: n, anonymizedName: `Tekst ${n}`, rank: n, label: 'Gemiddeld', grade: 7, theta: 3 - n, standardError: 0.5, reliability: '', judgementCount: 5,
  }));
  results.push({ textId: 7, anonymizedName: 'Tekst 7', reliability: '', judgementCount: 0 });
  const say = (...texts: string[]) => texts.map(text => ({ text }));
  const feedback = new Map([
    [1, say('sterk begin', 'Beter dan Kim en tekst 4')],
    [5, say('Mist een slot', 'mist een slot.')],
    [6, say('mist een slot', 'kims argument zonder bewijs')],
  ]);
  const top = [{ text: 'Beter dan [naam] en [tekst]', count: 1 }, { text: 'sterk begin', count: 1 }];
  expect(classPicture(results, feedback, new Set(['kim']))).toEqual([
    top, [], [{ text: 'Mist een slot', count: 2 }, { text: '[naam] argument zonder bewijs', count: 1 }],
  ]);
  // In de eerste ronde staan de teksten niet op volgorde en geldt de groep van het scherm
  const placed = results.slice(0, 6).reverse().map(r => ({ ...r, place: { group: r.textId === 1 ? 0 : 1, doubt: [] } }));
  expect(classPicture(placed, feedback, new Set(['kim']))[0]).toEqual(top);
});

const date = new Date(2025, 0, 1);
const setup = async (commentA?: string) => {
  await db.assignments.add({ id: 1, title: 'Verzonnen', genre: 'Betoog', createdAt: date, updatedAt: date });
  await db.texts.bulkAdd([1, 2, 3].map(id => ({ id, assignmentId: 1, content: 'x', originalFilename: `v${id}.txt`, anonymizedName: `Tekst ${id}`, createdAt: date })));
  await db.judgements.bulkAdd([[1, 2], [1, 3], [2, 3]].map(([textAId, textBId]) => ({ assignmentId: 1, textAId, textBId, winner: 'A', raterId: 'rater-sam', createdAt: date, commentA }) as Judgement));
};
const open = () => render(createElement(MemoryRouter, { initialEntries: ['/klasbeeld/1'] },
  createElement(Routes, null, createElement(Route, { path: '/klasbeeld/:assignmentId', element: createElement(ClassPicture) }))));

it('bewaart het gekozen lespunt, ook in een back-up, en wist het weer', async () => {
  await setup('Goede opbouw');
  open();
  fireEvent.click((await screen.findAllByRole('button', { name: /Goede opbouw/ }))[0]);
  await screen.findByRole('heading', { name: 'Lespunt: Goede opbouw' });

  let file!: Blob;
  URL.createObjectURL = vi.fn((b: Blob) => { file = b; return 'blob:x'; });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await exportDataset(1);
  cleanup();
  await Promise.all(db.tables.map(t => t.clear()));
  await importDataset(new File([file], 'back-up.json'));
  expect((await db.assignmentMeta.toArray())[0].lessonPoint).toBe('Goede opbouw');

  await Promise.all(db.tables.map(t => t.clear()));
  await setup('Goede opbouw');
  await db.assignmentMeta.add({ assignmentId: 1, gradeBase: 6, lessonPoint: 'Goede opbouw' });
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Wis lespunt' }));
  await screen.findByRole('heading', { name: 'Kies een lespunt' });
  await waitFor(async () => expect(await db.assignmentMeta.get(1)).toMatchObject({ gradeBase: 6, lessonPoint: undefined }));
});

it('zegt erbij dat opmerkingen van een tekst zonder groep ontbreken', async () => {
  await db.assignments.add({ id: 1, title: 'Verzonnen', genre: 'Betoog', createdAt: date, updatedAt: date });
  const late = new Date(2025, 0, 2);
  await db.texts.bulkAdd(Array.from({ length: 9 }, (_, i) => ({ id: i + 1, assignmentId: 1, content: 'x', originalFilename: '', anonymizedName: `Tekst ${i + 1}`, createdAt: i < 8 ? date : late })));
  const vote = (textAId: number, textBId: number, commentB?: string) => ({ assignmentId: 1, textAId, textBId, winner: 'A', raterId: 'rater-sam', createdAt: textBId < 9 ? date : late, commentB }) as Judgement;
  for (let a = 1; a < 8; a++) for (let b = a + 1; b <= 8; b++) await db.judgements.add(vote(a, b, 'Goede opbouw'));
  await db.judgements.add(vote(1, 9, 'Te laat ingeleverd'));
  open();
  await screen.findByText(/Opmerkingen bij 1 tekst ontbreken hier, want daarvoor is nog te weinig vergeleken/);
  expect(screen.queryByText('Te laat ingeleverd')).toBeNull();
});

it('legt uit wat te doen als er nog geen opmerkingen zijn', async () => {
  await setup();
  open();
  await screen.findByRole('heading', { name: 'Nog geen opmerkingen' });
});
