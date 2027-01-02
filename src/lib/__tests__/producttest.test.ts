// @vitest-environment jsdom
// Fouten uit de producttest: cijfers die verdwenen, een dood spoor naar cijfers en het deel per persoon. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ManageStudentsDialog } from '@/components/ManageStudentsDialog';
import Compare from '@/pages/Compare';
import Dashboard from '@/pages/Dashboard';
import Results from '@/pages/Results';
import { db, type Assignment, type Judgement } from '../db';
import { exportTextsOnly } from '../exportImport';
import { messageFor } from '../shared-file';

const date = (i: number) => new Date(2025, 0, 1, 0, i);
/** Alle paren van n teksten, of de eerste count; de laagste wint */
const votes = (n: number, count = Infinity, raterId = 'rater-sam'): Judgement[] => {
  const pairs: Judgement[] = [];
  for (let gap = 1; gap < n; gap++) for (let a = 1; a + gap <= n; a++) {
    pairs.push({ assignmentId: 1, textAId: a, textBId: a + gap, winner: 'A', raterId, createdAt: date(pairs.length) });
  }
  return pairs.slice(0, count);
};
const setup = async (n: number, extra: Partial<Assignment>, judgements: Judgement[]) => {
  await db.assignments.add({ id: 1, title: 'Verzonnen', genre: 'Betoog', createdAt: date(0), updatedAt: date(0), ...extra });
  await db.texts.bulkAdd(Array.from({ length: n }, (_, i) => ({
    id: i + 1, assignmentId: 1, content: `Verzonnen ${i + 1}`, originalFilename: `v${i + 1}.txt`, anonymizedName: `Tekst ${i + 1}`, createdAt: date(0),
  })));
  await db.judgements.bulkAdd(judgements);
};
const show = (path: string, route: string, page: () => ReactNode) => render(createElement(MemoryRouter, { initialEntries: [path] },
  createElement(Routes, null, createElement(Route, { path: route, element: createElement(page) }))));
const results = () => show('/results/1', '/results/:assignmentId', Results);
const compare = () => show('/compare/1', '/compare/:assignmentId', Compare);
const manage = () => render(createElement(ManageStudentsDialog, { assignmentId: 1, assignmentTitle: 'Verzonnen', open: true, onOpenChange() {}, onUpdate() {}, onAddFiles() {} }));

beforeAll(() => {
  window.scrollTo = vi.fn();
  window.confirm = () => true;
  Element.prototype.scrollIntoView = vi.fn(); // kent jsdom niet
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as never;
});
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  localStorage.setItem('raterName', 'Sam');
});
afterEach(() => { cleanup(); localStorage.clear(); });

it('houdt cijfers en vaste cijfers na het verwijderen van een leerling', async () => {
  await setup(11, { comparisonsPerText: 10 }, votes(11));
  await db.assignmentMeta.add({ assignmentId: 1, anchors: [{ textId: 1, grade: 9 }] } as never);
  manage();
  fireEvent.click(await screen.findByRole('button', { name: 'Tekst 11 verwijderen' }));
  await waitFor(async () => expect(await db.texts.count()).toBe(10));
  await waitFor(async () => expect(await db.judgements.count()).toBe(45)); // gemiddeld nog 9
  cleanup();
  results();
  await screen.findByRole('table');
  expect(screen.queryByText('Onderste groep')).toBeNull();
});

it('houdt cijfers na het toevoegen van een leerling', async () => {
  await setup(11, { comparisonsPerText: 10 }, votes(11));
  manage();
  fireEvent.change(await screen.findByLabelText('Nieuwe leerling toevoegen'), { target: { value: 'Nieuw' } });
  fireEvent.click(screen.getByRole('button', { name: 'Toevoegen' }));
  await waitFor(async () => expect(await db.texts.count()).toBe(12));
  // In het venster zelf: een losse melding lag over de knop Sluiten, en de nieuwe leerling stond buiten beeld
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Nieuw is toegevoegd.'));
  expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toHaveProperty('textContent', expect.stringContaining('Nieuw'));
  cleanup();
  results();
  await screen.findByRole('table');
});

it('onthoudt dat er cijfers waren, maar maakt van een eerste ronde geen cijfers', async () => {
  await setup(11, { comparisonsPerText: 10 }, votes(11));
  results();
  await screen.findByRole('table');
  expect((await db.assignments.get(1))!.gradesShown).toBe(true);
  cleanup();
  await Promise.all(db.tables.map(t => t.clear()));
  await setup(12, { comparisonsPerText: 7 }, votes(12, 42));
  results();
  await screen.findByText('Onderste groep');
  expect((await db.assignments.get(1))!.gradesShown).toBeUndefined();
});

it('gaat van drie naar vijf groepen en dan naar cijfers', async () => {
  // In een kring: bij afstand 1, 2, 3 en 6 komt elke tekst precies 7 keer aan de beurt
  const around = (...steps: number[]) => votes(12).filter(j => steps.includes(Math.min(j.textBId - j.textAId, 12 - j.textBId + j.textAId)));
  await setup(12, { comparisonsPerText: 7 }, around(1, 2, 3, 6));
  results();
  await screen.findByText(/Je hebt drie groepen.*Vanaf gemiddeld 8 keer per tekst worden het vijf groepen/);
  cleanup();
  await db.judgements.bulkAdd(around(4));
  await db.assignments.update(1, { comparisonsPerText: 9 });
  compare();
  await screen.findByText(/Je krijgt: vijf groepen/);
  cleanup();
  results();
  await screen.findByText(/Je hebt vijf groepen/);
  const headings = ['Bovenste groep', 'Tweede groep', 'Middelste groep', 'Vierde groep', 'Onderste groep'];
  expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual(headings);
  expect((await db.assignments.get(1))!.gradesShown).toBeUndefined();
  cleanup();
  await db.judgements.bulkAdd(around(5));
  results();
  await screen.findByRole('table');
});

it('belooft geen drie groepen als een lager aantal de vijf groepen laat staan', async () => {
  await setup(12, { comparisonsPerText: 8 }, votes(12, 54)); // gemiddeld 9
  show('/', '/', Dashboard);
  const choose = async (value: string) => {
    fireEvent.change(await screen.findByRole('slider'), { target: { value } });
    return screen.getByText('Dit krijg je:').parentElement!.textContent;
  };
  fireEvent.click(await screen.findByRole('button', { name: 'Meer' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Aantal vergelijkingen' }));
  expect(await choose('7')).toMatch(/al genoeg vergeleken voor vijf groepen\. Die blijven.*Cijfers krijg je vanaf gemiddeld 10/);
  expect(screen.getByRole('dialog').textContent).not.toMatch(/[Dd]rie groepen|worden het vijf/);
  expect(await choose('9')).toContain('Vijf groepen en een lijst');
  cleanup();
  // Van voor de keuze: die toont nu cijfers, dus vijf groepen zijn er nog niet
  await db.assignments.update(1, { comparisonsPerText: undefined });
  show('/', '/', Dashboard);
  fireEvent.click(await screen.findByRole('button', { name: 'Meer' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Aantal vergelijkingen' }));
  expect(await choose('7')).toMatch(/^Dit krijg je: Vijf groepen en een lijst/);
  cleanup();
  // Al boven de 10: ook na een lager aantal blijven er cijfers, met of zonder eerdere keuze
  await db.judgements.bulkAdd(votes(12).slice(54));
  show('/', '/', Dashboard);
  fireEvent.click(await screen.findByRole('button', { name: 'Meer' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Aantal vergelijkingen' }));
  const grades = 'Dit krijg je: Een volgorde met cijfers. De cijfers geven alleen een richting.';
  expect(await choose('7')).toBe(grades);
  cleanup();
  await db.assignments.update(1, { comparisonsPerText: 11, gradesShown: true });
  show('/', '/', Dashboard);
  fireEvent.click(await screen.findByRole('button', { name: 'Meer' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Aantal vergelijkingen' }));
  expect(await choose('7')).toBe(grades);
});

it('houdt drie groepen zolang er met een wachtende tekst maar negen meedoen', async () => {
  await setup(10, { comparisonsPerText: 9 }, [...votes(9), ...votes(9, 7, 'rater-robin')]); // gemiddeld 8,6
  await db.texts.update(10, { createdAt: date(60) });
  results();
  await screen.findByText('Nog geen groep');
  screen.getByText('Middelste groep');
  expect(screen.queryByText('Tweede groep')).toBeNull();
  expect(document.body.textContent).not.toContain('Vijf groepen zie je');
});

it('zegt bij een kleine groep dat cijfers een collega vragen', async () => {
  await setup(8, { comparisonsPerText: 7 }, votes(8));
  results();
  await screen.findByRole('button', { name: 'Cijfers met een collega' });
  expect(screen.queryByRole('button', { name: 'Doorgaan voor cijfers' })).toBeNull();
  cleanup();
  compare();
  await screen.findByText(/Met 8 teksten krijg je cijfers alleen als er een collega bij komt/);
});

it('stopt bij het eigen deel en laat wie dat wil toch verdergaan', async () => {
  await setup(12, { comparisonsPerText: 14 }, votes(12, 42));
  compare();
  await screen.findByText('Klaar: jouw deel zit erop');
  screen.getByText(/^42 vergelijkingen/);
  fireEvent.click(screen.getByRole('button', { name: 'Toch alleen verder' }));
  await screen.findByText(/42 van ca. 66/);
  expect((await screen.findAllByRole('button', { name: /is beter/ })).length).toBeGreaterThan(0);
  cleanup();
  show('/', '/', Dashboard);
  await screen.findByRole('button', { name: 'Ga verder' }); // de keuze blijft gelden
});

it('noemt op elk scherm hetzelfde aantal voor jou nadat je deelde', async () => {
  await setup(12, { comparisonsPerText: 10, together: true }, votes(12, 20));
  show('/', '/', Dashboard);
  await screen.findByText(/Nog ca. 10 keuzes/);
  cleanup();
  results();
  await screen.findByText(/voor alle beoordelaars samen, waarvan ca. 10 voor jou/);
});

it('belooft geen groepen als de uitslag cijfers toont', async () => {
  await setup(10, { comparisonsPerText: 9, gradesShown: true }, votes(10));
  compare();
  await screen.findByText(/Je krijgt: een volgorde met cijfers/);
});

it('spreekt bij delen de helft af, zonder de cijfers van de afzender mee te sturen', async () => {
  await setup(25, { comparisonsPerText: 10, gradesShown: true }, votes(25, 5));
  let file: Blob | undefined;
  URL.createObjectURL = vi.fn((b: Blob) => { file = b; return 'blob:x'; }) as never;
  await exportTextsOnly(1);
  const text = await new Promise<string>(r => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsText(file!); });
  const { assignment } = JSON.parse(text);
  expect(assignment.together).toBe(true);
  expect(assignment.gradesShown).toBeUndefined();
  show('/', '/', Dashboard);
  fireEvent.click(await screen.findByRole('button', { name: /Deel met collega/ }));
  await screen.findByText(/5 van ca. 63/);
  // Op een ander adres dan de openbare app: de collega krijgt het openbare adres en stuurt een bestand terug
  const message = (await screen.findByLabelText<HTMLTextAreaElement>('Bericht voor je collega')).value;
  expect(message).toContain('https://loumeister.github.io/comparatief-beoordelen/');
  expect(message).not.toContain(location.origin);
  expect(message).toContain('"Maak bestand"');
  expect(message).not.toContain('de link');
  expect(messageFor('Betoog', 'https://loumeister.github.io')).toContain('stuur mij de link of het bestand');
  screen.getByText(/_opdracht\.json" staat bij je downloads/);
});

it('laat opdrachten zonder eigen keuze doorgaan zoals ze deden', async () => {
  await setup(12, {}, votes(12, 60));
  compare();
  await screen.findByText(/60 van ca. 66/);
});

it('stuurt wie zijn deel deed niet naar "vergelijk verder" als een nieuwe tekst nog losstaat', async () => {
  await setup(13, { comparisonsPerText: 10, together: true }, votes(12, 60));
  results();
  await screen.findByText(/Jouw deel is klaar\. Open de link of het bestand van je collega/);
  expect(screen.queryByText(/Sommige teksten zijn nog niet met de rest vergeleken/)).toBeNull();
});

it('laat een leerling zonder vergelijkingen buiten de uitslag en de cijfers van de anderen gelijk', async () => {
  const shown = async () => {
    results();
    const rows = (await screen.findAllByRole('row')).slice(1).map(r => r.textContent!);
    const line = screen.getAllByRole('button', { name: /, cijfer / }).length;
    cleanup();
    return { rows, line };
  };
  // Niet alle teksten gelijk verdeeld, zodat een extra 7 de spreiding verandert
  await setup(12, { comparisonsPerText: 10 }, votes(12, 60));
  const before = await shown();
  await db.texts.add({ assignmentId: 1, content: '', originalFilename: '', anonymizedName: 'Nieuw', createdAt: date(1) });
  const after = await shown();
  const strip = (s: string) => s.replace(/Genoeg vergeleken: (ja|bijna|nog niet)|(Ja|Bijna|Nog niet)$/g, '');
  expect(after.rows.slice(0, 12).map(strip)).toEqual(before.rows.map(strip));
  expect(after.rows[12]).toMatch(/^–Nieuw/);
  expect(after.rows[12]).toContain('Nog 3 vergelijkingen nodig voor een cijfer');
  expect(after.rows[12]).not.toMatch(/\d,\d|[Gg]emiddeld|groep/);
  expect(after.line).toBe(12);
  expect(await db.scores.count()).toBe(12);
});

it('zet een tekst zonder vergelijkingen in geen groep', async () => {
  await setup(13, { comparisonsPerText: 7 }, votes(12, 42));
  results();
  await screen.findByText('Onderste groep');
  screen.getByText('Nog geen groep');
  expect(screen.getByRole('button', { name: /Tekst 13/ }).textContent).toBe('Tekst 13 (v13): nog 3 vergelijkingen nodig voor een groep');
});

it('laat een vast cijfer op een tekst zonder vergelijkingen niet meetellen, maar wel weghalen', async () => {
  await setup(13, { comparisonsPerText: 10, gradesShown: true }, votes(12, 60));
  await db.assignmentMeta.add({ assignmentId: 1, anchors: [{ textId: 13, grade: 9 }] } as never);
  results();
  await screen.findByText(/Het vaste cijfer van Tekst 13 \(v13\) telt pas mee als die tekst vaker is vergeleken/);
  expect(screen.queryByText('Geijkt cijfer')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Vast cijfer aanpassen voor Tekst 13 (v13)' }));
  await screen.findByText('(nog geen cijfer berekend)');
  fireEvent.click(screen.getByRole('button', { name: 'Niet meer vastzetten' }));
  await waitFor(async () => expect((await db.assignmentMeta.get(1))!.anchors).toEqual([]));
  await screen.findByRole('table');
});

it('geeft een nieuwe leerling pas bij de derde vergelijking een cijfer, en schuift de anderen tot dan niet', async () => {
  const cells = async () => {
    results();
    const rows = (await screen.findAllByRole('row')).slice(1).map(r => [...r.querySelectorAll('td')].map(c => c.textContent!));
    cleanup();
    return rows.map(c => [c[0], c[2], c[4]].join(' ')); // rang, label, cijfer
  };
  await setup(12, { comparisonsPerText: 10 }, votes(12, 60));
  const before = await cells();
  await db.texts.add({ id: 13, assignmentId: 1, content: '', originalFilename: '', anonymizedName: 'Nieuw', createdAt: date(1) });
  for (const [opponent, left] of [[6, 'Nog 2 vergelijkingen nodig voor een cijfer'], [3, 'Nog 1 vergelijking nodig voor een cijfer']] as const) {
    await db.judgements.add({ assignmentId: 1, textAId: 13, textBId: opponent, winner: 'A', raterId: 'rater-sam', commentA: 'Goed slot', createdAt: date(90) });
    expect((await cells()).slice(0, 12)).toEqual(before);
    results();
    expect((await screen.findAllByText(left)).length).toBeGreaterThan(0);
    cleanup();
  }
  await db.judgements.add({ assignmentId: 1, textAId: 13, textBId: 9, winner: 'A', raterId: 'rater-sam', createdAt: date(91) });
  const rows = await cells();
  expect(rows).toHaveLength(13);
  expect(rows.every(r => /^\d+ \w+ \d+,\d$/.test(r))).toBe(true);
});

it('wist met de opdracht ook het lespunt en de namen die de browser erbij bewaarde', async () => {
  await setup(3, {}, votes(3));
  await db.assignmentMeta.bulkAdd([{ assignmentId: 1, lessonPoint: 'mooi slot' }, { assignmentId: 99, lessonPoint: 'van eerder' }]);
  localStorage.setItem('afzender-1', 'Robin');
  localStorage.setItem('terugsturen-1', JSON.stringify({ times: [], name: 'Robin' }));
  show('/', '/', Dashboard);
  fireEvent.click(await screen.findByRole('button', { name: /^Meer/ }));
  fireEvent.click(await screen.findByRole('button', { name: /^Verwijder/ }));
  await waitFor(async () => expect(await db.assignments.count()).toBe(0));
  await waitFor(async () => expect(await db.assignmentMeta.count()).toBe(0));
  await waitFor(() => expect(localStorage.getItem('afzender-1')).toBeNull());
  await waitFor(() => expect(localStorage.getItem('terugsturen-1')).toBeNull());
});

it('meldt geen vast cijfer meer van een verwijderde leerling', async () => {
  await setup(11, {}, votes(11));
  await db.assignmentMeta.add({ assignmentId: 1, anchors: [{ textId: 99, grade: 9 }] } as never);
  results();
  await screen.findByRole('table');
  expect(screen.queryByText('Je hebt cijfers vastgezet')).toBeNull();
});
