// @vitest-environment jsdom
// Een opmerking bij een tekst zonder opnieuw te oordelen, getypt in Leerlingfeedback. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { SendBackDialog } from '@/components/SendBackDialog';
import Results from '@/pages/Results';
import { countNotBackedUp, saveToFile } from '../backup';
import { db, type Assignment, type Judgement, type TextRemark } from '../db';
import { exportDataset, exportTextsOnly, importDataset } from '../exportImport';
import { ownRoundDone } from '../remarks';
import { mergeRemarks, readRemarks, saveRemark } from '../text-remarks';

const date = new Date(2025, 0, 1);
const remark = (id: string, text: string, at = 1, raterId = 'rater-sam'): TextRemark => ({ id, raterId, raterName: 'Sam', text, at });
let file!: Blob;
const made = async (write: () => Promise<unknown>) => {
  await write();
  const reader = new FileReader(); // jsdom kent Blob.text niet
  await new Promise(ok => { reader.onload = ok; reader.readAsText(file); });
  return JSON.parse(reader.result as string);
};
const load = (data: unknown) => importDataset(new File([JSON.stringify(data)], 'x.json'));

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  URL.createObjectURL = vi.fn((b: Blob) => { file = b; return 'blob:x'; });
  URL.revokeObjectURL = vi.fn();
  HTMLAnchorElement.prototype.click = vi.fn();
});
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  localStorage.setItem('raterName', 'Sam');
  await db.assignments.add({ id: 1, title: 'Verzonnen', genre: 'Betoog', createdAt: date, updatedAt: date });
  await db.texts.bulkAdd(['Noor', 'Sem', 'Bilal'].map((name, i) => ({ id: i + 1, assignmentId: 1, content: `Verzonnen ${i + 1}`, originalFilename: `${name}.docx`, anonymizedName: `Tekst ${i + 1}`, createdAt: date })));
  await db.judgements.bulkAdd([[1, 2], [1, 3], [2, 3]].map(([textAId, textBId]) => ({ assignmentId: 1, textAId, textBId, winner: 'A', raterId: 'rater-sam', raterName: 'Sam', createdAt: date, commentA: textAId === 1 ? 'goede opbouw' : undefined }) as Judgement));
});
afterEach(() => { cleanup(); localStorage.clear(); });

const openDialog = async () => {
  render(createElement(MemoryRouter, { initialEntries: ['/results/1'] }, createElement(Routes, null, createElement(Route, { path: '/results/:assignmentId', element: createElement(Results) }))));
  fireEvent.click(await screen.findByRole('button', { name: 'Leerlingfeedback' }));
  return screen.findByRole('dialog');
};
const scores = async () => (await db.scores.toArray()).map(({ textId, theta, rank, grade, label }) => ({ textId, theta, rank, grade, label }));

it('bewaart een opmerking zonder oordeel, met dezelfde uitslag, en laat de rij staan waar je typt', async () => {
  await openDialog();
  const before = await scores();
  screen.getByText('Nog geen opmerking bij 2 leerlingen.');
  fireEvent.change(screen.getByLabelText(/^Opmerking bij Tekst 2/), { target: { value: 'beter dan Noor' } });
  screen.getByText('Nog geen opmerking bij 1 leerling.');
  screen.getByText('Let op: hierin lijkt een klasgenoot te staan, dus dit gaat niet op het blad.');
  fireEvent.change(screen.getByLabelText(/^Opmerking bij Tekst 2/), { target: { value: 'sterk slot' } });
  cleanup(); // meteen weg: wat je typte, blijft
  await waitFor(async () => expect((await db.texts.get(2))!.remarks).toMatchObject([{ text: 'sterk slot', raterId: 'rater-sam' }]));
  expect(await db.judgements.count()).toBe(3);

  await openDialog();
  expect(await scores()).toEqual(before);
  screen.getByText('Nog geen opmerking bij 1 leerling.');
  fireEvent.click(screen.getByRole('button', { name: '2 leerlingen hebben al een opmerking' }));
  expect(screen.getByLabelText<HTMLTextAreaElement>(/^Opmerking bij Tekst 2/).value).toBe('sterk slot');
  screen.getByText('goede opbouw');
  expect(screen.getByRole('dialog').textContent).not.toMatch(/Topgroep|emiddeld|rang|groep/i);
});

it('gaat mee in een back-up, en een oude back-up brengt een gewiste opmerking niet terug', async () => {
  await saveRemark(2, remark('a', 'sterk slot'));
  const backup = await made(() => exportDataset(1));
  await saveRemark(2, remark('a', '', 2));
  await load(backup);
  expect((await db.texts.get(2))!.remarks).toEqual([remark('a', '', 2)]);

  await db.assignments.clear(); await db.texts.clear(); await db.judgements.clear();
  await load(backup);
  expect((await db.texts.toArray()).map(t => t.remarks?.map(r => r.text))).toEqual([undefined, ['sterk slot'], undefined]);
});

it('deelt opmerkingen met een collega zonder bekende namen, en voegt die van de collega toe', async () => {
  await saveRemark(1, remark('a', 'Goed gedaan, Noor'));
  const shared = await made(() => exportTextsOnly(1));
  expect(shared.judgements).toEqual([]);
  expect(shared.texts[0].remarks[0].text).toBe('Goed gedaan, [naam]');
  expect((await db.texts.get(1))!.remarks![0].text).toBe('Goed gedaan, Noor');

  shared.texts[0].remarks.push(remark('b', 'mooi begin', 5, 'rater-sam')); // een collega met dezelfde naam
  expect(await load(shared)).toMatchObject({ isNew: false, newTexts: 0, newJudgements: 0, newRemarks: 1 });
  expect((await db.texts.get(1))!.remarks!.map(r => r.text)).toEqual(['Goed gedaan, Noor', 'mooi begin']);
  expect(await load(shared)).toMatchObject({ newRemarks: 0 });
});

it('telt een losse opmerking mee voor de back-up, ook na aanpassen', async () => {
  await saveToFile(1);
  expect(await countNotBackedUp(1)).toBe(0);
  await saveRemark(2, remark('a', 'sterk slot'));
  expect(await countNotBackedUp(1)).toBe(1);
  await saveToFile(1);
  expect(await countNotBackedUp(1)).toBe(0);
  await saveRemark(2, remark('a', 'sterker slot', 2));
  expect(await countNotBackedUp(1)).toBe(1);
});

it('zegt bij Stuur terug dat opmerkingen alleen met het bestand meegaan', async () => {
  await db.judgements.toCollection().modify({ commentA: undefined });
  await saveRemark(2, remark('a', 'van een ander', 1, 'rater-robin'));
  const show = () => render(createElement(SendBackDialog, { assignmentId: 1, onClose() {}, onFile() {} }));
  show();
  await screen.findByRole('dialog');
  expect(screen.queryByText(/gaan alleen mee met het bestand/)).toBeNull();
  cleanup();
  await saveRemark(2, remark('b', 'sterk slot'));
  show();
  await screen.findByText(/gaan alleen mee met het bestand/);
});

it('laat elke losse opmerking zien die op het blad komt, ook twee onder dezelfde naam of zonder naam', async () => {
  await saveRemark(2, remark('thuis', 'sterk slot'));
  await saveRemark(2, remark('school', 'let op d/t', 1, 'rater-anon'));
  await saveRemark(3, remark('robin', 'van Robin', 1, 'rater-robin'));
  await openDialog();
  fireEvent.click(screen.getByRole('button', { name: '3 leerlingen hebben al een opmerking' }));
  const fields = [screen.getByLabelText<HTMLTextAreaElement>(/^Opmerking bij Tekst 2/), screen.getByLabelText<HTMLTextAreaElement>('Opmerking 2 bij Tekst 2')];
  expect(fields.map(f => f.value)).toEqual(['sterk slot', 'let op d/t']);
  expect(screen.getByText('van Robin').tagName).toBe('LI');
  fireEvent.change(fields[0], { target: { value: 'sterk slot!' } });
  fireEvent.change(fields[1], { target: { value: '' } });
  cleanup();
  await waitFor(async () => expect((await db.texts.get(2))!.remarks!.map(r => r.text)).toEqual(['sterk slot!', '']));
});

it('laat in een opdracht van een collega diens opmerking staan, ook zonder naam', async () => {
  await saveRemark(2, remark('a', 'van de afzender', 1, 'rater-anon'));
  localStorage.setItem('terugsturen-1', 'ja');
  await openDialog();
  fireEvent.click(screen.getByRole('button', { name: '2 leerlingen hebben al een opmerking' }));
  expect(screen.getByText('van de afzender').tagName).toBe('LI');
  expect(screen.getByLabelText<HTMLTextAreaElement>(/^Opmerking bij Tekst 2/).value).toBe('');
});

it('toont opmerkingen van een ander pas als de eigen ronde klaar is', async () => {
  await db.assignments.update(1, { comparisonsPerText: 2, together: true });
  await db.judgements.clear();
  await saveRemark(2, remark('a', 'van Robin', 1, 'rater-robin'));
  await saveRemark(1, remark('b', 'van mezelf'));
  localStorage.setItem('terugsturen-1', 'ja');
  const judge = (textAId: number, textBId: number, raterId = 'rater-sam') =>
    db.judgements.add({ assignmentId: 1, textAId, textBId, winner: 'A', raterId, raterName: raterId, createdAt: date, commentA: raterId === 'rater-sam' ? undefined : 'keuze van Robin' } as Judgement);
  await judge(1, 2); // de eigen helft is twee keuzes

  await openDialog();
  within(screen.getByRole('dialog')).getByText('Opmerkingen van een collega zie je zodra jouw ronde klaar is.');
  fireEvent.click(screen.getByRole('button', { name: '1 leerling heeft al een opmerking' }));
  expect(document.body.textContent).not.toMatch(/van Robin/);
  expect(screen.getAllByLabelText('Met opmerkingen', { selector: 'svg' })).toHaveLength(1);
  cleanup();

  await judge(1, 3);
  await openDialog();
  fireEvent.click(screen.getByRole('button', { name: '2 leerlingen hebben al een opmerking' }));
  screen.getByText('van Robin');
  expect(screen.queryByText(/zodra jouw ronde klaar is/)).toBeNull();
});

it('kent een eigen ronde, ook voor wie de opdracht deelde', async () => {
  const texts = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, assignmentId: 1, content: '', originalFilename: '', anonymizedName: `${i}`, createdAt: date }));
  const pairs = texts.flatMap((a, i) => texts.slice(i + 1).map(b => [a.id, b.id]));
  const by = (raterId: string, n: number) => pairs.slice(0, n).map(([textAId, textBId]) => ({ assignmentId: 1, textAId, textBId, winner: 'A', raterId, createdAt: date }) as Judgement);
  const a = { id: 1, title: 'x', genre: 'x', createdAt: date, updatedAt: date, comparisonsPerText: 7, together: true }; // 28 samen, 14 elk
  const done = (own: number, other: number, received = false, assignment: Assignment = a, me = 'rater-sam') => ownRoundDone(assignment, texts, [...by('rater-sam', own), ...by('rater-robin', other)], me, received);
  expect(done(5, 3)).toBe(false);
  expect(done(14, 3)).toBe(true); // de collega deed minder dan de helft
  expect(done(0, 10)).toBe(false); // nog niet begonnen
  expect(done(0, 28)).toBe(true); // anderen deden alles al
  expect(done(5, 3, false, a, 'rater-anon')).toBe(true); // back-up teruggezet in een andere browser
  expect(done(0, 0, true)).toBe(false);
  expect(done(13, 0, true)).toBe(false);
  expect(done(14, 0, true)).toBe(true);
  expect(done(5, 3, false, { ...a, comparisonsPerText: undefined })).toBe(true); // van vóór de keuze
  expect(done(5, 0, true, { ...a, comparisonsPerText: undefined })).toBe(false); // maar niet bij de ontvanger
  expect(done(5, 3, false, { ...a, together: undefined })).toBe(true); // nooit gedeeld: de ander is dan jouw vorige naam
});

it('verwijst alleen bij een opmerking van tijdens het vergelijken naar Mijn oordelen, en opent anders de lijst', async () => {
  await saveRemark(2, remark('a', 'beter dan Noor'));
  await openDialog();
  screen.getByText(/^In één opmerking lijkt/);
  expect(screen.getByLabelText<HTMLTextAreaElement>(/^Opmerking bij Tekst 2/).value).toBe('beter dan Noor'); // de lijst staat al open
  const warning = () => screen.getByLabelText('Opmerkingen met een klasgenoot').parentElement!;
  expect(within(warning()).queryByRole('button', { name: 'Mijn oordelen' })).toBeNull();
  cleanup();
  await db.judgements.toCollection().modify({ commentA: undefined });
  await openDialog();
  expect(within(screen.getByRole('dialog')).queryByRole('button', { name: 'Mijn oordelen' })).toBeNull(); // niets van tijdens het vergelijken
  cleanup();
  await db.texts.update(2, { remarks: [] });
  await db.judgements.toCollection().modify(j => { if (j.textAId === 1) j.commentA = 'beter dan Sem'; });
  await openDialog();
  within(warning()).getByRole('button', { name: 'Mijn oordelen' });
  screen.getByRole('button', { name: '1 leerling heeft al een opmerking', expanded: false });
});

it('typt verder op wat een ander tabblad intussen bewaarde', async () => {
  await saveRemark(2, remark('a', 'sterk slot'));
  await openDialog();
  fireEvent.click(screen.getByRole('button', { name: '2 leerlingen hebben al een opmerking' }));
  await saveRemark(2, remark('a', 'sterk slot, maar let op d/t', 2));
  fireEvent.focus(window);
  await waitFor(() => expect(screen.getByLabelText<HTMLTextAreaElement>(/^Opmerking bij Tekst 2/).value).toBe('sterk slot, maar let op d/t'));
});

it('zet het origineel terug over de afgedekte kopie, in elke volgorde', async () => {
  await saveRemark(1, remark('a', 'Goed gedaan, Noor'));
  const shared = await made(() => exportTextsOnly(1));
  const covered = readRemarks(shared.texts[0].remarks);
  for (const [first, second] of [[covered, [remark('a', 'Goed gedaan, Noor')]], [[remark('a', 'Goed gedaan, Noor')], covered]]) {
    expect(mergeRemarks(first, second).map(r => r.text)).toEqual(['Goed gedaan, Noor']);
  }
});

it('weigert rommel uit een bestand en houdt de nieuwste versie', () => {
  expect(readRemarks('x')).toEqual([]);
  expect(readRemarks([null, 3, { id: 'a' }, { ...remark('b', 'goed'), text: {} }, remark('d', 'x', 1e300), { ...remark('c', 'goed'), extra: 1 }])).toEqual([remark('c', 'goed')]);
  expect(mergeRemarks([remark('a', 'nieuw', 3)], [remark('a', 'oud', 2), remark('b', 'x')]).map(r => r.text)).toEqual(['nieuw', 'x']);
});

it('brengt je vanuit de waarschuwing bij het veld van een losse opmerking', async () => {
  await saveRemark(2, remark('a', 'beter dan Noor'));
  await openDialog();
  fireEvent.click(screen.getByRole('button', { name: /^\d+ leerling(en hebben| heeft) al een opmerking$/ })); // dicht
  fireEvent.click(screen.getByRole('button', { name: 'Pas de opmerking bij Tekst 2 aan' }));
  expect(document.activeElement).toBe(screen.getByLabelText(/^Opmerking bij Tekst 2/));
});
