// @vitest-environment jsdom
// Meningsverschillen bespreken, van resultaten tot eindoordeel. Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import Compare from '@/pages/Compare';
import Discuss from '@/pages/Discuss';
import Results from '@/pages/Results';
import { StudentDetailsDialog } from '@/components/StudentDetailsDialog';
import { db, type Judgement } from '../db';
import { getEffectiveJudgements } from '../effective-judgements';
import { importDataset } from '../exportImport';
import { findDisagreements } from '../rater-analysis';

const date = (i: number) => new Date(2025, 0, 1, i);
const texts = [1, 2, 3].map(id => ({
  id, assignmentId: 1, content: `Verzonnen tekst ${id}`, originalFilename: `verzonnen${id}.txt`,
  anonymizedName: `Tekst ${id}`, createdAt: date(0),
}));
const vote = (rater: string, textAId: number, textBId: number, winner: Judgement['winner'], i: number) => ({
  assignmentId: 1, textAId, textBId, winner, raterId: `rater-${rater.toLowerCase()}`, raterName: rater,
  createdAt: date(i), isFinal: false,
});
// Anna en Bram zijn het oneens over 1-2 en 2-3, eens over 1-3. Bram heeft de teksten andersom.
const votes = [
  { ...vote('Anna', 1, 2, 'A', 1), commentA: 'Sterke opbouw' }, vote('Anna', 2, 3, 'A', 2), vote('Anna', 1, 3, 'A', 3),
  vote('Bram', 2, 1, 'A', 4), vote('Bram', 3, 2, 'A', 5), vote('Bram', 3, 1, 'B', 6),
];

beforeAll(() => {
  window.scrollTo = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
});
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  await db.assignments.add({ id: 1, title: 'Verzonnen opdracht', genre: 'Betoog', createdAt: date(0), updatedAt: date(0) });
  await db.texts.bulkAdd(texts);
  await db.judgements.bulkAdd(votes);
  localStorage.setItem('raterName', 'Anna');
});
afterEach(() => { cleanup(); localStorage.clear(); });

const open = (path: string) => render(createElement(MemoryRouter, { initialEntries: [path] },
  createElement(Routes, null,
    createElement(Route, { path: '/results/:assignmentId', element: createElement(Results) }),
    createElement(Route, { path: '/compare/:assignmentId', element: createElement(Compare) }),
    createElement(Route, { path: '/discuss/:assignmentId', element: createElement(Discuss) }))));
const click = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }));
const finals = async () => (await db.judgements.toArray()).filter(j => j.isFinal);
const settle = (winner: Judgement['winner'], i = 10) => db.judgements.add({ ...vote('Anna', 1, 2, winner, i), isFinal: true });

it('toont keuzes pas na het eigen oordeel, bewaart het eindoordeel en laat eerdere oordelen staan', async () => {
  open('/results/1');
  await screen.findByText(/Over 2 paren kozen jullie verschillend/);
  expect(document.body.textContent).not.toMatch(/(Anna|Bram): /);
  await click('Bespreek meningsverschillen');

  await screen.findByText(/1 van 2/);
  expect(document.body.textContent).not.toMatch(/Anna|Bram|Sterke opbouw|Afspraak/); // ook de reden pas na je keuze
  await click(/^Tekst 2 is beter/);
  const reveal = within(screen.getByRole('status'));
  expect(reveal.getAllByRole('listitem').map(li => li.textContent)).toEqual(
    ['Anna: Tekst 1Over Tekst 1: Sterke opbouw', 'Bram: Tekst 2Geen opmerking geschreven.']);
  expect(await finals()).toHaveLength(0); // nog niets bewaard
  await click('Bewaar eindoordeel');

  await screen.findByText(/2 van 2/);
  expect(document.activeElement?.textContent).toBe('Welke tekst is beter?');
  expect(document.body.textContent).not.toMatch(/Anna|Bram/); // tweede paar begint weer onbevangen
  expect(await finals()).toMatchObject([{ textAId: 1, textBId: 2, winner: 'B', raterName: 'Anna' }]);
  await click('Sla over');

  await screen.findByText(/Over één paar kozen jullie verschillend/);
  expect(screen.getByText('Eindoordeel: Tekst 2')).toBeTruthy();
  expect(screen.getByText('Beoordelaars (2)')).toBeTruthy();
  expect(await db.judgements.count()).toBe(votes.length + 1);
  expect(getEffectiveJudgements(await db.judgements.toArray())).toHaveLength(5);
});

it('wijzigt een eindoordeel; het nieuwste telt', async () => {
  await settle('A');
  open('/results/1');
  await click('Wijzig eindoordeel over Tekst 1 en Tekst 2');
  await click(/^Gelijkwaardig/);
  expect(screen.getByText('Eindoordeel tot nu toe:').textContent).toContain('Tekst 1');
  await click('Bewaar eindoordeel');
  await screen.findByText('Eindoordeel: Gelijkwaardig');
  expect(await finals()).toHaveLength(2);
});

it('drukt het eindoordeel uit in dezelfde volgorde als de keuzes', async () => {
  await db.judgements.add({ ...vote('Cato', 2, 1, 'A', 10), isFinal: true });
  const [first] = findDisagreements(await db.judgements.toArray(), texts).filter(d => d.finalWinner);
  expect(first).toMatchObject({ textAId: 1, finalWinner: 'B' });
});

it('houdt een eindoordeel in de lijst als de keuzes later niet meer botsen', async () => {
  await settle('B');
  await db.judgements.add(vote('Bram', 1, 2, 'A', 20)); // Bram herzag op een ander apparaat
  const pairs = findDisagreements(await db.judgements.toArray(), texts);
  expect(pairs.find(d => d.textBId === 2)).toMatchObject({ finalWinner: 'B' });
});

it('houdt opmerkingen en laat zien welke keuzes een eindoordeel vervangt', async () => {
  await settle('B');
  open('/results/1');
  await screen.findByText('Beoordelaars (2)');
  cleanup();
  render(createElement(StudentDetailsDialog, { mayRead: () => true, textId: 1, studentName: 'Tekst 1', assignmentId: 1, open: true, onOpenChange() {} }));
  await screen.findByText('Vergelijkingen (4)'); // de keuzes van beide docenten blijven vergelijkingen
  expect(screen.getByText('Sterke opbouw')).toBeTruthy();
  expect(screen.getAllByText(/Voor de rangorde telt het eindoordeel/)).toHaveLength(2);
  expect(screen.getByText('2 keer gekozen, 1 keer niet gekozen en 0 keer gelijkwaardig.')).toBeTruthy();
});

it('vergelijken stelt een paar met eindoordeel niet meer voor en laat het niet herzien', async () => {
  // Alleen deze twee teksten: elk voorstel zou het besproken paar zijn
  await db.texts.delete(3);
  await db.judgements.filter(j => j.textAId === 3 || j.textBId === 3).delete();
  await settle('B');
  open('/compare/1');
  await screen.findByText(/^Klaar:/);
  await click(/Mijn oordelen/);
  await screen.findByText('Eindoordeel gegeven');
  expect(screen.queryByRole('button', { name: 'Herzie' })).toBeNull();
});

it('een back-up met eindoordeel geeft na terugzetten hetzelfde eindoordeel', async () => {
  await settle('B');
  const judgements = await db.judgements.toArray();
  const backup = { assignment: { id: 1, title: 'Terug', genre: 'Betoog' }, texts, judgements };
  await importDataset(new File([JSON.stringify(backup)], 'x.json'));
  const id = (await db.assignments.where('title').equals('Terug').first())!.id!;
  const of = async (a: number) => findDisagreements(
    await db.judgements.where('assignmentId').equals(a).toArray(), await db.texts.where('assignmentId').equals(a).toArray(),
  ).map(({ textAId, textBId, ...d }) => d);
  await waitFor(async () => expect(await of(id)).toEqual(await of(1)));
});

it('zet een opmerking bij de goede tekst, ook als de collega de teksten andersom had', async () => {
  await db.judgements.add({ ...vote('Cato', 2, 1, 'B', 10), commentA: 'Warrig', comment: 'oud' });
  const [pair] = findDisagreements(await db.judgements.toArray(), texts).filter(d => d.textBId === 2);
  expect(pair.raterVotes.find(v => v.raterName === 'Cato')).toMatchObject({ winner: 'A', comments: [{ textName: 'Tekst 2', text: 'Warrig' }] });
});

it('bewaart de afspraak, toont die bij de resultaten en neemt die mee uit een back-up', async () => {
  open('/discuss/1?pair=1-2');
  await click(/^Tekst 2 is beter/);
  const field = screen.getByLabelText(/Afspraak voor de volgende keer/);
  fireEvent.change(field, { target: { value: ' Eerst de onderbouwing ' } });
  await click('Bewaar eindoordeel');
  await waitFor(() => expect(document.body.textContent).toContain('Afspraak voor de volgende keer: Eerst de onderbouwing'));
  const backup = { assignment: await db.assignments.get(1), texts, judgements: await db.judgements.toArray() };
  await db.assignments.update(1, { afspraak: undefined });
  await importDataset(new File([JSON.stringify(backup)], 'x.json'));
  expect((await db.assignments.get(1))!.afspraak).toBe('Eerst de onderbouwing');
});

it('verbergt ook hier de opmerkingen van een ander tot de eigen ronde klaar is', async () => {
  await db.assignments.update(1, { comparisonsPerText: 20, together: true });
  localStorage.setItem('raterName', 'Cato');
  localStorage.setItem('terugsturen-1', 'ja');
  open('/discuss/1');
  await click(/^Tekst 1 is beter/);
  await screen.findByText('Opmerkingen van een collega zie je zodra jouw ronde klaar is.');
  expect(document.body.textContent).not.toMatch(/Sterke opbouw/);
});
