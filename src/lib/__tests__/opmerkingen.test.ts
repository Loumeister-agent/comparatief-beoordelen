// @vitest-environment jsdom
// Opmerkingen en het paar bij Herzie en Ongedaan maken, en de cijferinstellingen. Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { GradingSettingsDialog } from '@/components/GradingSettingsDialog';
import Compare from '@/pages/Compare';
import { db, type Judgement } from '../db';

// Niet echt op het krulletje wachten: op een volle server liep de eerste test daardoor tegen de tijdslimiet
vi.mock('@/lib/constants', async (original) => ({ ...await original<typeof import('../constants')>(), MARK_MS: 0 }));

const date = new Date(2025, 0, 1);
const setup = async (count: number, judgements: Partial<Judgement>[] = []) => {
  await db.assignments.add({ id: 1, title: 'Verzonnen opdracht', genre: 'Betoog', createdAt: date, updatedAt: date });
  await db.texts.bulkAdd(Array.from({ length: count }, (_, i) => ({
    id: i + 1, assignmentId: 1, content: `Verzonnen ${i + 1}`, originalFilename: `v${i + 1}.txt`, anonymizedName: `Tekst ${i + 1}`, createdAt: date,
  })));
  await db.judgements.bulkAdd(judgements.map(j => ({ assignmentId: 1, raterId: 'rater-sam', winner: 'A', createdAt: date, ...j }) as Judgement));
  render(createElement(MemoryRouter, { initialEntries: ['/compare/1'] },
    createElement(Routes, null, createElement(Route, { path: '/compare/:assignmentId', element: createElement(Compare) }))));
  await ready();
};
// Op tekst zoeken: op rol rekent jsdom bij elke poging de stijl van de hele pagina door
const ready = () => waitFor(() => expect(screen.getAllByText(/^Tekst \d is beter$/)[0].closest('button')).toHaveProperty('disabled', false));
const undoButton = () => screen.queryByText('Ongedaan maken')?.closest('button');
const fields = () => screen.getAllByLabelText(/^Opmerking bij/) as HTMLTextAreaElement[];
const names = () => fields().map(f => f.id);
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const choose = async (key = 'a') => {
  const before = await db.judgements.count();
  fireEvent.keyDown(window, { key });
  await waitFor(async () => expect(await db.judgements.count()).toBe(before + 1));
};
const undo = async () => {
  await waitFor(() => expect(undoButton()).toHaveProperty('disabled', false));
  fireEvent.click(undoButton()!);
  await waitFor(() => expect(undoButton()).toBeUndefined());
  await ready();
};
const revise = async () => {
  fireEvent.click(screen.getByRole('button', { name: /Mijn oordelen/ }));
  fireEvent.click((await screen.findAllByRole('button', { name: /Herzie/ }))[0]);
  await screen.findByText('herziet');
};
const saved = async () => (await db.judgements.toArray()).map(j => [j.commentA, j.commentB]);

beforeAll(() => {
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
});
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  localStorage.setItem('raterName', 'Sam');
});
afterEach(() => { cleanup(); localStorage.clear(); });

it('brengt bij ongedaan maken hetzelfde paar en de opmerkingen terug, en daarna het paar waar je was', async () => {
  await setup(6);
  const first = names();
  type(fields()[0], 'goede opbouw');
  await choose();
  await waitFor(() => expect(names()).not.toEqual(first));
  await ready();
  const second = names();
  const other = second.findIndex(id => !first.includes(id));
  type(fields()[other], 'al getypt');
  await undo();
  expect(names()).toEqual(first);
  expect(fields()[0].value).toBe('goede opbouw');
  await choose('b');
  await waitFor(() => expect(names()).toEqual(second));
  expect(fields()[other].value).toBe('al getypt');
  expect((await saved()).flat().filter(Boolean)).toEqual(['goede opbouw']);
});

it('bewaart bij ongedaan maken beide opmerkingen als het volgende paar dezelfde tekst had', async () => {
  await setup(3); // twee paren uit drie teksten delen altijd een tekst
  const first = names();
  fields().forEach(f => type(f, 'eerst'));
  await choose();
  await waitFor(() => expect(names()).not.toEqual(first));
  await ready();
  fields().forEach(f => type(f, 'daarna'));
  await undo();
  expect(names()).toEqual(first);
  expect(fields().map(f => f.value).sort()).toEqual(['eerst', 'eerst\ndaarna']);
});

it('houdt bij herzien de opmerkingen van toen, en wat je bij het volgende paar al typte', async () => {
  await setup(4, [{ textAId: 1, textBId: 2, commentA: 'sterk begin', commentB: 'veel fouten' }]);
  const current = names();
  type(fields()[0], 'al getypt');
  await revise();
  expect(fields().map(f => f.value).sort()).toEqual(['sterk begin', 'veel fouten']);
  await choose('b');
  expect((await saved()).at(-1)).toEqual(['sterk begin', 'veel fouten']);
  await waitFor(() => expect(names()).toEqual(current));
  expect(fields()[0].value).toBe('al getypt');
});

it('neemt bij herzien de ene opmerking van een oud oordeel mee', async () => {
  await setup(3, [{ textAId: 1, textBId: 2, comment: 'oude opmerking' }]);
  await revise();
  expect(fields().map(f => f.value)).toEqual(['oude opmerking', 'oude opmerking']);
});

it('zet na ongedaan maken van een herziening het eerdere oordeel terug en laat je opnieuw herzien', async () => {
  await setup(4, [{ textAId: 1, textBId: 2, commentA: 'eerst' }]);
  await revise();
  const pair = names();
  type(fields().find(f => f.value === 'eerst')!, 'later');
  await choose('b');
  await undo();
  await screen.findByText('herziet');
  expect(names()).toEqual(pair);
  expect(fields().map(f => f.value).sort()).toEqual(['', 'later']);
  expect(await saved()).toEqual([['eerst', undefined]]);
  screen.getByText(/^1 van ca\. 6 vergelijkingen/);
  fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
  expect(fields().map(f => f.value)).toEqual(['', '']);
  await revise();
  expect(fields().map(f => f.value).sort()).toEqual(['', 'later']);
  await choose('b');
  await screen.findByRole('button', { name: 'Ongedaan maken' });
  screen.getByText(/^1 van ca\. 6 vergelijkingen/);
});

it('laat een gewiste opmerking weg na ongedaan maken van de herziening', async () => {
  await setup(4, [{ textAId: 1, textBId: 2, commentA: 'eerst' }]);
  await revise();
  type(fields().find(f => f.value === 'eerst')!, '');
  await choose('b');
  await undo();
  await screen.findByText('herziet');
  expect(fields().map(f => f.value)).toEqual(['', '']);
});

it('toont de bewaarde opmerking weer als je het wissen annuleert', async () => {
  await setup(4, [{ textAId: 1, textBId: 2, commentA: 'eerst' }]);
  await revise();
  type(fields().find(f => f.value === 'eerst')!, '');
  fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
  await revise();
  expect(fields().map(f => f.value).sort()).toEqual(['', 'eerst']);
});

it('stopt met herzien als een andere beoordelaar verdergaat, zonder opmerkingen van de vorige', async () => {
  await setup(4, [{ textAId: 1, textBId: 2, commentA: 'van Sam' }]);
  fields().forEach(f => type(f, 'ook van Sam'));
  await revise();
  fireEvent.click(screen.getByRole('button', { name: 'Naam wijzigen' }));
  type(screen.getByLabelText('Wat is je naam?'), 'Kim');
  fireEvent.click(screen.getByRole('button', { name: 'Start met vergelijken' }));
  await ready();
  expect(screen.queryByText('herziet')).toBeNull();
  expect(fields().map(f => f.value)).toEqual(['', '']);
});

it('gaat na herzien terug naar het zelf gekozen paar, met wat je daar typte', async () => {
  await setup(4, [{ textAId: 1, textBId: 2 }]);
  fireEvent.click(screen.getByRole('button', { name: 'Kies zelf een paar' }));
  for (const [i, name] of ['Tekst 3', 'Tekst 4'].entries()) {
    fireEvent.keyDown(screen.getAllByRole('combobox')[i], { key: 'Enter' });
    fireEvent.keyDown(await screen.findByRole('option', { name }), { key: 'Enter' });
  }
  fireEvent.click(screen.getByRole('button', { name: 'Vergelijk' }));
  await screen.findByText('zelf gekozen paar');
  const chosen = names();
  type(fields()[0], 'al getypt');
  await revise();
  await choose('b');
  await screen.findByText('zelf gekozen paar');
  await waitFor(() => expect(names()).toEqual(chosen));
  expect(fields()[0].value).toBe('al getypt');
});

it('bewaart 6.5 en 1.5 met een punt goed, en weigert wat geen cijfer is', async () => {
  const onOpenChange = vi.fn();
  render(createElement(GradingSettingsDialog, { assignmentId: 1, assignmentTitle: 'Verzonnen', open: true, onOpenChange }));
  const base = await screen.findByLabelText('Basiscijfer');
  type(base, '65');
  fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
  expect(await db.assignmentMeta.get(1)).toBeUndefined();
  expect(onOpenChange).not.toHaveBeenCalled();
  type(base, '6.5');
  type(screen.getByLabelText('Spreiding'), '1.5');
  fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  expect(await db.assignmentMeta.get(1)).toMatchObject({ gradeBase: 6.5, gradeScale: 1.5 });
});
