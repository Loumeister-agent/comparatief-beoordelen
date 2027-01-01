// @vitest-environment jsdom
// Klasbeeld: opmerkingen per groep zonder namen, en het gekozen lespunt. Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import ClassPicture from '@/pages/ClassPicture';
import { ManageStudentsDialog } from '@/components/ManageStudentsDialog';
import { classmateRemarks, classPicture } from '../class-picture';
import { coverStudents, knownNames } from '../known-names';
import { db, type Judgement } from '../db';
import { FIVE_GROUPS } from '../groups';
import type { ExportData } from '../export';
import { exportDataset, importDataset } from '../exportImport';

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn(); // kent jsdom niet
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
  // In de eerste ronde staan de teksten niet op volgorde en tellen vijf groepen weer als drie
  const placed = results.slice(0, 6).reverse().map(r => ({ ...r, place: { names: FIVE_GROUPS, group: r.textId! - 1, doubt: [] } }));
  expect(classPicture(placed, feedback, new Set(['kim']))).toEqual(classPicture(results, feedback, new Set(['kim'])));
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

const names = (...files: string[]) => knownNames(files.map(f => ({ content: '', originalFilename: `${f}.docx`, anonymizedName: 'Tekst 1' })));

it('laat gewone woorden staan en dekt namen in andere vormen af', () => {
  const known = names('Sam Kort', 'Kim Goed', 'Bo Slot', 'Anne-Marie Bedacht', 'Roos Verzonnen', 'Noor Nep');
  const cover = (text: string) => coverStudents(text, known);
  expect(cover('te kort, maar zijn idee is goed')).toBe('te kort, maar zijn idee is goed');
  expect(cover('Goed idee. Slot ontbreekt')).toBe('Goed idee. Slot ontbreekt');
  expect(cover('beter dan Kort')).toBe('beter dan [naam]');
  expect(cover('zoals Annemarie, Roosje, noortje, Kimmie en Sams zus')).toBe('zoals [naam], [naam], [naam], [naam] en [naam] zus');
  for (const text of ['Noem in je tekst drie argumenten', 'in de tekst twee keer', '- Goed gedaan', '"Goed" is te vaag']) expect(cover(text)).toBe(text);
  expect(cover('sterker dan tekst drie. Mooi')).toBe('sterker dan [tekst]. Mooi');
  expect(cover('Tekst drie had meer dan tekst vijf qua opbouw')).toBe('[tekst] had meer dan [tekst] qua opbouw');
  expect(cover('net als tekst drie en Tekst 12')).toBe('net als [tekst] en [tekst]');
});

it('vindt opmerkingen over een klasgenoot, niet over de leerling zelf', () => {
  const student = (textId: number, name: string): ExportData => ({ textId, anonymizedName: `Tekst ${textId}`, originalFilename: `${name}.docx`, reliability: '', judgementCount: 5 });
  const feedback = new Map([
    [1, [{ text: "duidelijke alinea's, net als bij Noor" }, { text: 'goed gedaan, Daan' }]],
    [2, [{ text: 'sterker dan tekst 1' }, { text: 'tekst 2 is kort' }]],
  ]);
  expect(classmateRemarks([student(1, 'Daan Nep'), student(2, 'Noor Bedacht')], feedback, names('Daan Nep', 'Noor Bedacht')).map(m => [m.student.textId, m.text]))
    .toEqual([[1, "duidelijke alinea's, net als bij Noor"], [2, 'sterker dan tekst 1']]);
});

const named = async (commentA: string) => {
  await setup(commentA);
  for (const [i, name] of ['Daan', 'Sam', 'Hanna'].entries()) await db.texts.update(i + 1, { originalFilename: `${name}.docx` });
};

it('houdt de naam van een verwijderde leerling afgedekt en zegt dat een lespunt weg is', async () => {
  window.confirm = () => true;
  await named('opbouw zoals bij Hanna');
  render(createElement(ManageStudentsDialog, { assignmentId: 1, assignmentTitle: 'x', open: true, onOpenChange() {}, onUpdate() {}, onAddFiles() {} }));
  fireEvent.click(await screen.findByRole('button', { name: 'Tekst 3 verwijderen' }));
  await waitFor(async () => expect((await db.assignments.get(1))!.names).toEqual(['hanna']));
  cleanup();
  await db.assignmentMeta.put({ assignmentId: 1, lessonPoint: 'mooi slot' });
  open();
  await screen.findByRole('button', { name: /opbouw zoals bij \[naam\]/ });
  expect(document.body.textContent).not.toContain('Hanna');
  screen.getByRole('heading', { name: 'Lespunt: mooi slot' });
  screen.getByText(/staat niet meer in de lijst/);
});

it('dekt een later bekende naam ook in het lespunt af, en laat de docent het lespunt aanpassen', async () => {
  await named('net zo sterk als Hanna');
  await db.assignmentMeta.put({ assignmentId: 1, lessonPoint: 'net zo sterk als Hanna' }); // gekozen voordat Hanna erbij kwam
  open();
  await screen.findByRole('heading', { name: 'Lespunt: net zo sterk als [naam]' });
  expect(screen.getAllByRole('button', { pressed: true })).not.toHaveLength(0);

  const edit = (value: string) => {
    fireEvent.click(screen.getByRole('button', { name: 'Pas aan' }));
    fireEvent.change(screen.getByLabelText('Lespunt in je eigen woorden'), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Bewaar' }));
  };
  edit('Onderbouw je standpunt');
  await screen.findByRole('heading', { name: 'Lespunt: Onderbouw je standpunt' });
  expect(document.activeElement?.textContent).toBe('Pas aan');
  screen.getByText(/Bewaard bij deze opdracht/);
  await waitFor(async () => expect(await db.assignmentMeta.get(1)).toMatchObject({ lessonPoint: 'Onderbouw je standpunt', lessonPointEdited: true }));
  edit('Schrijf zoals Hanna');
  await screen.findByText(/hierin lijkt een leerling te staan/);
});

it('onthoudt ook de naam van een verwijderde leerling die alleen nog in het lespunt staat', async () => {
  window.confirm = () => true;
  await named('goed');
  await db.assignmentMeta.put({ assignmentId: 1, lessonPoint: 'begin zoals Hanna', lessonPointEdited: true });
  render(createElement(ManageStudentsDialog, { assignmentId: 1, assignmentTitle: 'x', open: true, onOpenChange() {}, onUpdate() {}, onAddFiles() {} }));
  fireEvent.click(await screen.findByRole('button', { name: 'Tekst 3 verwijderen' }));
  await waitFor(async () => expect((await db.assignments.get(1))!.names).toEqual(['hanna']));
});
