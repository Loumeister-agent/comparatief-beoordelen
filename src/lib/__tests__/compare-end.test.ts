// @vitest-environment jsdom
// Einde, teller en advies bij het vergelijken. Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { useResultsData } from '@/hooks/use-results-data';
import Compare from '@/pages/Compare';
import Dashboard from '@/pages/Dashboard';
import Results from '@/pages/Results';
import { db, type Judgement } from '../db';
import { assignmentNameKey } from '../rater-id';
import { comparisonAdvice } from '../reliability-status';
import { pairKey } from '../utils';

const date = (i: number) => new Date(2025, 0, 1, 0, i);
const vote = (raterId: string, textAId: number, textBId: number, winner: Judgement['winner'], i: number): Judgement =>
  ({ assignmentId: 1, textAId, textBId, winner, raterId, createdAt: date(i) });

const setup = async (count: number, judgements: Judgement[] = []) => {
  await db.assignments.add({ id: 1, title: 'Verzonnen opdracht', genre: 'Betoog', createdAt: date(0), updatedAt: date(0) });
  await db.texts.bulkAdd(Array.from({ length: count }, (_, i) => ({
    id: i + 1, assignmentId: 1, content: `Verzonnen ${i + 1}`, originalFilename: `v${i + 1}.txt`,
    anonymizedName: `Tekst ${i + 1}`, createdAt: date(0),
  })));
  await db.judgements.bulkAdd(judgements);
};

const at = (path: string, route: string, element: ReactNode) =>
  createElement(MemoryRouter, { initialEntries: [path] },
    createElement(Routes, null, createElement(Route, { path: route, element })));

beforeAll(() => {
  window.scrollTo = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
});
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  localStorage.setItem('raterName', 'Sam');
});
afterEach(() => { cleanup(); localStorage.clear(); });

// Vastgelegd met de code van vóór de wijziging aan het vergelijkscherm
it('laat rangorde, cijfers en zekerheid op het resultatenscherm gelijk', async () => {
  await setup(5, [
    vote('rater-sam', 1, 2, 'A', 1), vote('rater-sam', 2, 3, 'A', 2), vote('rater-sam', 3, 4, 'EQUAL', 3),
    vote('rater-sam', 4, 5, 'A', 4), vote('rater-sam', 1, 5, 'A', 5), vote('rater-sam', 1, 2, 'B', 6),
    vote('rater-robin', 1, 2, 'A', 7), vote('rater-robin', 3, 5, 'B', 8), vote('rater-robin', 2, 4, 'A', 9),
  ]);
  const { result } = renderHook(() => useResultsData(), {
    wrapper: ({ children }: { children: ReactNode }) => at('/results/1', '/results/:assignmentId', children),
  });
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.results.map(r => `${r.rank}. ${r.anonymizedName}: ${r.grade} ${r.theta.toFixed(3)} ${r.standardError.toFixed(3)}`))
    .toMatchInlineSnapshot(`
      [
        "1. Tekst 2: 8.4 1.449 1.138",
        "2. Tekst 1: 8.4 1.360 1.230",
        "3. Tekst 4: 6.6 -0.366 1.081",
        "4. Tekst 5: 6.1 -0.934 1.094",
        "5. Tekst 3: 5.5 -1.510 1.184",
      ]
    `);
});

const openCompare = () => render(at('/compare/1', '/compare/:assignmentId', createElement(Compare)));
const counter = () => document.querySelector('h1 + p')!.textContent!.split('•')[0].trim();

it('biedt elk paar één keer aan, telt door en eindigt met een weg naar de resultaten', async () => {
  await setup(6);
  openCompare();
  for (let i = 0; i < 15; i++) {
    await waitFor(() => expect(counter()).toBe(`${i} van ca. 15 vergelijkingen`));
    if (i === 10) { cleanup(); openCompare(); await waitFor(() => expect(counter()).toBe('10 van ca. 15 vergelijkingen')); }
    await waitFor(() => expect(screen.getAllByRole('button', { name: /is beter/ })[0]).toHaveProperty('disabled', false));
    fireEvent.keyDown(window, { key: 'a' });
    await waitFor(async () => expect(await db.judgements.count()).toBe(i + 1));
  }
  await screen.findByText('Klaar: er zijn geen paren meer voor jou');
  screen.getByText(/Laat ook een collega meebeoordelen\. Klik daarvoor op het startscherm op "Deel met collega"/);
  screen.getByText(comparisonAdvice(new Array(6).fill(5), 1, 20));
  screen.getByRole('button', { name: 'Bekijk resultaten' });
  const pairs = (await db.judgements.toArray()).map(j => pairKey(j.textAId, j.textBId));
  expect(new Set(pairs).size).toBe(15);
}, 20_000); // na elke keuze staat de krul even op het blad

it('laat een collega dezelfde paren wel beoordelen, maar geen paar met een eindoordeel', async () => {
  await setup(3, [vote('rater-robin', 1, 2, 'A', 1), vote('rater-robin', 2, 3, 'A', 2), { ...vote('rater-robin', 1, 3, 'A', 3), isFinal: true }]);
  openCompare();
  for (let i = 3; i < 5; i++) {
    await waitFor(() => expect(counter()).toBe(`${i} van ca. 5 vergelijkingen`));
    await waitFor(() => expect(screen.getAllByRole('button', { name: /is beter/ })[0]).toHaveProperty('disabled', false));
    fireEvent.keyDown(window, { key: 'a' });
    await waitFor(async () => expect(await db.judgements.count()).toBe(i + 1));
  }
  await screen.findByText(/^Klaar:/);
});

it('stuurt wie alle paren deed niet terug naar het vergelijkscherm, ook als een collega nog bezig is', async () => {
  const pairs = [[1, 2], [1, 3], [2, 3]];
  await setup(3, [...pairs.map(([a, b], i) => vote('rater-sam', a, b, 'A', i)), vote('rater-robin', 1, 2, 'A', 9)]);
  const openResults = () => render(at('/results/1', '/results/:assignmentId', createElement(Results)));
  openResults();
  await screen.findByText(/Er zijn geen paren meer voor jou\. Laat nog een collega meebeoordelen/);
  expect(screen.queryByRole('button', { name: 'Verder vergelijken' })).toBeNull();
  screen.getByRole('button', { name: 'Mijn oordelen' });
  cleanup();
  localStorage.setItem('raterName', 'Robin');
  openResults();
  await screen.findByText(/Vergelijk verder.*voor alle beoordelaars samen, waarvan ca. 2 voor jou/);
  screen.getByRole('button', { name: 'Verder vergelijken' });
  cleanup();
  await db.judgements.bulkAdd([vote('rater-robin', 1, 3, 'A', 10), { ...vote('rater-sam', 2, 3, 'A', 11), isFinal: true }]);
  openResults();
  await screen.findByText(/Alle teksten zijn met elkaar vergeleken\. Laat nog een collega meebeoordelen/);
});

it('schat het totaal voor een gewone klas op twintig vergelijkingen per tekst, ook met een oud opgeslagen aantal', async () => {
  await setup(25);
  await db.assignments.update(1, { numComparisons: 10 });
  openCompare();
  await waitFor(() => expect(counter()).toBe('0 van ca. 250 vergelijkingen'));
});

it('noemt een groep pas betrouwbaar als het resultatenscherm dat ook doet', async () => {
  // Zelfde oordelen op beide schermen, rond de grens
  const pairs = Array.from({ length: 6 }, (_, a) => Array.from({ length: 5 - a }, (_, k) => [a + 1, a + k + 2])).flat();
  const seen = new Set<boolean>();
  for (const raters of [1, 2, 3, 4, 5]) {
    await Promise.all(db.tables.map(t => t.clear()));
    await setup(6, Array.from({ length: raters }, (_, r) => pairs.map(([a, b], i) => vote(`rater-${r}`, a, b, (i + r) % 3 ? 'A' : 'B', i))).flat());
    openCompare();
    await waitFor(() => counter());
    const compareReliable = !!screen.queryByText(/klaar met vergelijken/i);
    seen.add(compareReliable);
    cleanup();
    render(at('/results/1', '/results/:assignmentId', createElement(Results)));
    await screen.findByText('Rangorde');
    expect(!!screen.queryByText('Klaar met vergelijken')).toBe(compareReliable);
    cleanup();
  }
  expect(seen.size).toBe(2);
});

it('telt op het startscherm hetzelfde als op het vergelijkscherm, ook met een collega erbij', async () => {
  const pairs = [[1, 2], [3, 4], [5, 6], [1, 3], [2, 5], [4, 6], [1, 4], [2, 6]];
  await setup(6, [...pairs.map(([a, b], i) => vote('rater-sam', a, b, 'A', i)), vote('rater-robin', 1, 2, 'B', 20)]);
  render(at('/', '/', createElement(Dashboard)));
  await screen.findByText(/9 van ca\. 16 vergelijkingen/);
  expect(screen.queryByText(/^0 van de/)).toBeNull();
  cleanup();
  openCompare();
  await waitFor(() => expect(counter()).toBe('9 van ca. 16 vergelijkingen'));
  // Bij een ontvangen opdracht kan een andere naam gelden: Robin heeft nog veertien paren
  cleanup();
  localStorage.setItem(assignmentNameKey(1), 'Robin');
  render(at('/', '/', createElement(Dashboard)));
  await screen.findByText(/9 van ca\. 23 vergelijkingen/);
  cleanup();
  openCompare();
  await waitFor(() => expect(counter()).toBe('9 van ca. 23 vergelijkingen'));
});

it('houdt ongedaan maken bereikbaar tot de volgende keuze, ook op het eindscherm', async () => {
  await setup(2);
  openCompare();
  await waitFor(() => expect(screen.getAllByRole('button', { name: /is beter/ })[0]).toHaveProperty('disabled', false));
  fireEvent.keyDown(window, { key: 'a' });
  await screen.findByText(/^Klaar:/);
  fireEvent.click(screen.getByRole('button', { name: 'Ongedaan maken' }));
  await screen.findByText('Welke tekst is beter?');
  expect(await db.judgements.count()).toBe(0);
  expect(screen.queryByRole('button', { name: 'Ongedaan maken' })).toBeNull();
});

it('biedt tijdens het herzien niet aan om een ander oordeel ongedaan te maken', async () => {
  await setup(4, [vote('rater-sam', 1, 2, 'A', 1)]);
  openCompare();
  await waitFor(() => expect(screen.getAllByRole('button', { name: /is beter/ })[0]).toHaveProperty('disabled', false));
  fireEvent.keyDown(window, { key: 'a' });
  await screen.findByRole('button', { name: 'Ongedaan maken' });
  await waitFor(() => expect(screen.getAllByRole('button', { name: /is beter/ })[0]).toHaveProperty('disabled', false));
  fireEvent.click(screen.getByRole('button', { name: /Mijn oordelen/ }));
  fireEvent.click((await screen.findAllByRole('button', { name: /Herzie/ })).at(-1)!);
  await screen.findByText('herziet');
  expect(screen.queryByText('Ongedaan maken')).toBeNull();
});

it('zegt op het startscherm dat een collega nodig is als je zelf klaar bent maar de norm niet haalt', async () => {
  await setup(3, [vote('rater-sam', 1, 2, 'A', 1), vote('rater-sam', 2, 3, 'A', 2), vote('rater-sam', 1, 3, 'A', 3)]);
  render(at('/', '/', createElement(Dashboard)));
  await screen.findByText(/3 teksten · 3 vergelijkingen/);
  screen.getByText('Nog niet genoeg vergeleken. Laat ook een collega meebeoordelen.');
  expect(document.querySelector('[style*="width: 100%"]')).toBeNull(); // geen volle balk
  expect(screen.queryByRole('button', { name: 'Ga verder' })).toBeNull();
  // Je oordelen blijven te herzien
  cleanup();
  render(at('/compare/1?oordelen', '/compare/:assignmentId', createElement(Compare)));
  await screen.findByText('Mijn oordelen (3)');
});

it('verlaagt het aantal vergelijkingen niet na eindoordelen: de keuzes van beide docenten blijven meetellen', async () => {
  // Elf teksten en twee docenten: ieder deed alle 55 paren, precies de norm
  const pairs = Array.from({ length: 11 }, (_, a) => Array.from({ length: 10 - a }, (_, k) => [a + 1, a + k + 2])).flat();
  await setup(11, ['sam', 'robin'].flatMap((r, n) => pairs.map(([a, b], i) => vote(`rater-${r}`, a, b, n && i % 6 === 0 ? 'B' : 'A', i))));
  const load = async () => {
    const { result } = renderHook(() => useResultsData(), {
      wrapper: ({ children }: { children: ReactNode }) => at('/results/1', '/results/:assignmentId', children),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    return result.current.results.map(r => [r.judgementCount, r.reliability]);
  };
  const enough = Array.from({ length: 11 }, () => [20, 'Vaak genoeg vergeleken']);
  expect(await load()).toEqual(enough);
  cleanup();
  await db.judgements.bulkAdd(pairs.filter((_, i) => i % 6 === 0).map(([a, b]) => ({ ...vote('rater-sam', a, b, 'A', 59), isFinal: true })));
  expect(await load()).toEqual(enough);
  cleanup();
  openCompare();
  await screen.findByText('Klaar met vergelijken');
  expect(counter()).toBe('110 vergelijkingen');
});

it('laat het label het geijkte en afgeronde cijfer volgen, zonder de cijfers te veranderen', async () => {
  const pairs = Array.from({ length: 6 }, (_, a) => Array.from({ length: 5 - a }, (_, k) => [a + 1, a + k + 2])).flat();
  await setup(6, pairs.map(([a, b], i) => vote('rater-sam', a, b, 'A', i)));
  const load = async (meta: object) => {
    await db.assignmentMeta.put({ assignmentId: 1, ...meta });
    const { result } = renderHook(() => useResultsData(), {
      wrapper: ({ children }: { children: ReactNode }) => at('/results/1', '/results/:assignmentId', children),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    cleanup();
    return result.current.results.map(r => `${r.grade} ${r.anchoredGrade ?? '-'} ${r.label}`);
  };
  expect(await load({ gradeRounding: 1 })).toMatchInlineSnapshot(`
    [
      "9 - Topgroep",
      "8 - Bovengemiddeld",
      "7 - Gemiddeld",
      "7 - Gemiddeld",
      "6 - Gemiddeld",
      "5 - Ondergemiddeld",
    ]
  `);
  expect(await load({ anchors: [{ textId: 1, grade: 7 }, { textId: 6, grade: 7 }] })).toMatchInlineSnapshot(`
    [
      "8.8 7 Gemiddeld",
      "8 7 Gemiddeld",
      "7.3 7 Gemiddeld",
      "6.7 7 Gemiddeld",
      "6 7 Gemiddeld",
      "5.2 7 Gemiddeld",
    ]
  `);
  expect(await load({ anchors: [{ textId: 1, grade: 9 }, { textId: 6, grade: 4 }] })).toMatchInlineSnapshot(`
    [
      "8.8 9 Topgroep",
      "8 7.9 Bovengemiddeld",
      "7.3 6.9 Bovengemiddeld",
      "6.7 6.1 Gemiddeld",
      "6 5.1 Gemiddeld",
      "5.2 4 Ondergemiddeld",
    ]
  `);
});

const allPairs = (n: number) => Array.from({ length: n }, (_, a) => Array.from({ length: n - 1 - a }, (_, k) => [a + 1, a + k + 2])).flat();

it('geeft na een eerste ronde drie groepen, zonder cijfers of scores op het scherm, en stopt met vergelijken', async () => {
  await setup(9, allPairs(9).map(([a, b], i) => vote('rater-sam', a, b, 'A', i)));
  await db.assignments.update(1, { comparisonsPerText: 8 });
  openCompare();
  await screen.findByText('Klaar: de eerste ronde zit erop');
  cleanup();
  const { container } = render(at('/results/1', '/results/:assignmentId', createElement(Results)));
  await screen.findByText('Eerste ronde klaar');
  for (const group of ['Bovenste groep', 'Middelste groep', 'Onderste groep']) expect(screen.getByRole('heading', { name: group }).parentElement!.querySelectorAll('li')).toHaveLength(3);
  expect(container.textContent).not.toMatch(/\d,\d|theta|Rangorde|Topgroep/i);
  expect(screen.queryByRole('button', { name: /achtergrondscores|vastzetten/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Leerlingfeedback' }));
  await screen.findByRole('button', { name: 'Download PDF' });
  expect(screen.queryByRole('checkbox')).toBeNull();
  // Met een collega erbij komt het gemiddelde boven de 10: dan wel cijfers
  cleanup();
  await db.judgements.bulkAdd(allPairs(9).map(([a, b], i) => vote('rater-robin', a, b, 'A', i)));
  render(at('/results/1', '/results/:assignmentId', createElement(Results)));
  await screen.findByText('Rangorde');
  expect(screen.queryByText('Bovenste groep')).toBeNull();
});

it('stelt na een eerste ronde een aantal voor dat cijfers geeft en bewaart dat', async () => {
  await setup(12, allPairs(12).filter(([a, b]) => (b - a) % 12 <= 4 || b - a >= 8).map(([a, b], i) => vote('rater-sam', a, b, 'A', i)));
  await db.assignments.update(1, { comparisonsPerText: 7 });
  render(at('/results/1', '/results/:assignmentId', createElement(Results)));
  fireEvent.click(await screen.findByRole('button', { name: 'Doorgaan voor cijfers' }));
  await waitFor(() => expect(screen.getByRole('slider')).toHaveProperty('value', '10'));
  fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
  await waitFor(async () => expect((await db.assignments.get(1))!.comparisonsPerText).toBe(10));
  expect(await db.judgements.count()).toBe(48);
});

it('laat een oudere opdracht haar cijfers houden als je het aantal ongewijzigd opslaat, en waarschuwt anders', async () => {
  await setup(12, allPairs(12).slice(0, 30).map(([a, b], i) => vote('rater-sam', a, b, 'A', i)));
  render(at('/', '/', createElement(Dashboard)));
  const openDialog = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Aantal vergelijkingen' }));
    await waitFor(() => expect(screen.getByRole('slider')).toHaveProperty('value', '20'));
  };
  fireEvent.click(await screen.findByRole('button', { name: 'Meer' }));
  await openDialog();
  expect(screen.queryByText(/toont nu altijd cijfers/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
  await waitFor(() => expect(screen.queryByRole('slider')).toBeNull());
  expect((await db.assignments.get(1))!.comparisonsPerText).toBeUndefined();
  await openDialog();
  fireEvent.change(screen.getByRole('slider'), { target: { value: '12' } });
  screen.getByText(/toont nu altijd cijfers/);
});

it('belooft op het eindscherm geen groepen als het gemiddelde met een collega erbij al cijfers geeft', async () => {
  await setup(8, ['sam', 'robin'].flatMap(r => allPairs(8).map(([a, b], i) => vote(`rater-${r}`, a, b, 'A', i))));
  await db.assignments.update(1, { comparisonsPerText: 7 });
  openCompare();
  await screen.findByText('Klaar met vergelijken');
  screen.getByText(/een volgorde met cijfers/);
});

it('toont bij terugkomst hoeveel keuzes en tijd er nog zijn, en stelt een back-up voor tot die gemaakt is', async () => {
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await setup(12, allPairs(12).slice(0, 12).map(([a, b], i) => vote('rater-sam', a, b, 'A', i)));
  await db.assignments.update(1, { comparisonsPerText: 7 });
  const open = () => render(at('/', '/', createElement(Dashboard)));
  open();
  await screen.findByText('Nog ca. 30 keuzes, naar schatting 1 tot 2 uur');
  screen.getByText('Nog niet alle keuzes staan in een back-up.');
  fireEvent.click(screen.getByRole('button', { name: 'Maak back-up' }));
  await waitFor(() => expect(screen.queryByText(/Nog niet alle keuzes/)).toBeNull());
  cleanup();
  // Volgende sessie: alleen de nieuwe keuze telt
  await db.judgements.add(vote('rater-sam', 5, 6, 'A', 30));
  open();
  await screen.findByText('Nog niet alle keuzes staan in een back-up.');
  vi.restoreAllMocks();
});

it('toont vooraf wie nog geen opmerking heeft en zet het cijfer standaard uit, zonder keuze voor een label', async () => {
  await setup(11, allPairs(11).map(([a, b], i) => ({ ...vote('rater-sam', a, b, 'A', i), commentA: a < 10 ? 'goede opbouw' : undefined })));
  const open = async () => {
    render(at('/results/1', '/results/:assignmentId', createElement(Results)));
    fireEvent.click(await screen.findByRole('button', { name: 'Leerlingfeedback' }));
    return screen.findByRole('dialog');
  };
  const dialog = await open();
  expect(dialog.textContent).toContain('Nog geen opmerking bij 2 leerlingen.');
  expect(screen.getByRole('list', { name: 'Leerlingen zonder opmerking' }).textContent).toMatch(/^Tekst 10.*Tekst 11/);
  expect(screen.getAllByRole('checkbox')).toEqual([screen.getByRole('checkbox', { name: 'Zet cijfer erbij' })]);
  expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('false');
  cleanup();
  await db.judgements.toCollection().modify({ commentA: undefined });
  expect((await open()).textContent).toContain('Er zijn nog geen opmerkingen.');
  expect([...document.querySelectorAll('[role=dialog] button')].find(b => b.textContent?.includes('Download PDF'))).toHaveProperty('disabled', true);
});

it('houdt leerdoel, uitleg en menu op een telefoon achter één knop, met naam en toestand voor een schermlezer', async () => {
  await setup(4, [vote('rater-sam', 1, 2, 'A', 1)]);
  await db.assignments.update(1, { leerdoel: 'Een standpunt onderbouwen' });
  openCompare();
  const goal = await screen.findByRole('button', { name: 'Leerdoel: Een standpunt onderbouwen' });
  expect(goal.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(goal);
  expect(goal.getAttribute('aria-expanded')).toBe('true');

  const more = screen.getByRole('button', { name: 'Meer' });
  fireEvent.click(more);
  expect(more.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Uitleg' }));
  expect(more.getAttribute('aria-expanded')).toBe('false');
  await screen.findByRole('dialog', { name: 'Zo vergelijk je' });
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  await waitFor(() => expect(document.activeElement).toBe(more));
});

it('toont op het lege startscherm de belofte meteen en de tijd op verzoek', async () => {
  render(at('/', '/', createElement(Dashboard)));
  const promise = await screen.findByText(/Gratis en zonder account\. De teksten blijven in je browser/);
  expect(promise.closest('details')).toBeNull();
  const details = screen.getByText(/Het is wel werk/).closest('details')!;
  expect(details.open).toBe(false);
});
