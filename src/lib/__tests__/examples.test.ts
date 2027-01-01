// @vitest-environment jsdom
// De voorbeeldmap: bewaren zonder namen, als bestand eruit en weer erin. Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import Board from '@/pages/Board';
import Dashboard from '@/pages/Dashboard';
import Examples from '@/pages/Examples';
import Lesson from '@/pages/Lesson';
import LessonMenu from '@/pages/LessonMenu';
import { db } from '../db';
import { PRACTICE_TEXTS } from '../practice';
import { addExample, examplesFile, openExamplesFile } from '../examples';

const date = new Date(2025, 0, 1);
const json = (blob: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsText(blob); });
const file = (examples: unknown[], version = 1) => JSON.stringify({ format: 'voorbeeldmap', version, examples });

beforeAll(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
});
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  await db.assignments.add({ id: 1, title: 'Verzonnen opdracht', genre: 'Betoog', createdAt: date, updatedAt: date });
  await db.texts.bulkAdd([['Noor', 'Groeten van noor en haar vriendin Yara.'], ['Sem', 'Een andere tekst.']].map(([name, content], i) => ({
    id: i + 1, assignmentId: 1, content, contentHtml: i ? undefined : `<p>${content}</p>`, originalFilename: `${name}.docx`, anonymizedName: name, createdAt: date,
  })));
});
afterEach(() => { cleanup(); sessionStorage.clear(); });

const open = (path: string) => render(createElement(MemoryRouter, { initialEntries: [path] }, createElement(Routes, null,
  createElement(Route, { path: '/', element: createElement(Dashboard) }),
  createElement(Route, { path: '/in-de-les', element: createElement(LessonMenu) }),
  createElement(Route, { path: '/voorbeelden', element: createElement(Examples) }),
  createElement(Route, { path: '/les', element: createElement(Lesson) }),
  createElement(Route, { path: '/les/:assignmentId', element: createElement(Lesson) }),
  createElement(Route, { path: '/bord', element: createElement(Board) }))));
const click = async (role: string, name: string | RegExp) => fireEvent.click(await screen.findByRole(role, { name }));
const type = async (label: string | RegExp, value: string) => fireEvent.change(await screen.findByLabelText(label), { target: { value } });

it('bewaart een kopie zonder namen, alleen met toestemming, en die blijft na het wissen van de opdracht', async () => {
  open('/les/1');
  await click('checkbox', /^Noor/);
  await click('button', 'Bewaar als voorbeeld');
  await type(/^Waarom/, 'Sterk slot van Noor');
  await type(/Staat er nog een naam in/, 'Yara');
  const save = screen.getByRole('button', { name: 'Bewaar' }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  await click('checkbox', /De leerling vindt het goed/);
  fireEvent.click(save);
  await waitFor(async () => expect(await db.examples.count()).toBe(1));
  const [example] = await db.examples.toArray();
  expect(example).toMatchObject({ content: 'Groeten van [naam] en haar vriendin [naam].', contentHtml: '<p>Groeten van [naam] en haar vriendin [naam].</p>', why: 'Sterk slot van [naam]', consent: true });
  expect(Object.keys(example).sort()).toEqual(['consent', 'content', 'contentHtml', 'createdAt', 'key', 'pages', 'why']);
  cleanup();

  await Promise.all([db.assignments.clear(), db.texts.clear()]);
  open('/');
  await click('link', 'In de les');
  await click('link', /^Voorbeeldmap \(1\)/);
  await click('button', 'Laat zien in de klas');
  await click('checkbox', /^Sterk slot/);
  await click('button', 'Toon op het bord');
  await screen.findByRole('region', { name: 'Tekst A' });
  expect(document.body.textContent).toContain('Groeten van [naam]');
  expect(document.body.textContent).not.toContain('Sterk slot');
});

it('dekt in een geplakte tekst namen uit de opdrachten af', async () => {
  open('/voorbeelden');
  await click('button', 'Eigen tekst toevoegen');
  await type(/^Waarom/, 'Slot van Noor');
  await type('Tekst', 'Ik ben Noor.');
  await screen.findByText(/Er lijkt een leerling in te staan/);
  await click('button', 'Bewaar');
  await waitFor(async () => expect(await db.examples.toArray()).toMatchObject([{ content: 'Ik ben [naam].', why: 'Slot van [naam]' }]));
});

it('vraagt in de oefening alleen bij een verzonnen tekst geen toestemming', async () => {
  await db.assignments.update(1, { practice: true });
  await db.texts.update(2, { content: PRACTICE_TEXTS[0].content });
  open('/les/1');
  await click('checkbox', /^Noor/);
  await click('button', 'Bewaar als voorbeeld');
  await screen.findByRole('checkbox', { name: /De leerling vindt het goed/ });
  await click('button', 'Annuleren');
  await click('checkbox', /^Noor/);
  await click('checkbox', /^Sem/);
  await click('button', 'Bewaar als voorbeeld');
  await screen.findByLabelText(/^Waarom/);
  expect(screen.queryByRole('checkbox', { name: /De leerling vindt het goed/ })).toBeNull();
});

it('neemt een eigen tekst op zonder vinkje', async () => {
  open('/voorbeelden');
  await click('button', 'Eigen tekst toevoegen');
  await type(/^Waarom/, 'Kort en helder');
  await type('Tekst', 'Een verzonnen alinea.');
  await click('button', 'Bewaar');
  await screen.findByRole('heading', { name: 'Kort en helder' });
  expect((await db.examples.toArray())[0].consent).toBeUndefined();
});

it('zet een bestand ongewijzigd terug en telt niets dubbel', async () => {
  await addExample({ content: 'Een', why: 'Eerste', consent: true });
  await addExample({ content: 'Twee', contentHtml: '<p>Twee</p>', why: 'Tweede' });
  const before = await db.examples.toArray();
  const saved = await json(await examplesFile());
  expect(await openExamplesFile(saved)).toEqual({ added: 0, known: 2, unreadable: 0 });
  await db.examples.clear();
  expect(await openExamplesFile(saved)).toEqual({ added: 2, known: 0, unreadable: 0 });
  expect(await db.examples.toArray()).toEqual(before);
});

it('vertrouwt een bestand van buiten niet', async () => {
  const good = { key: 'a', content: 'Goed', why: 'x'.repeat(500), consent: 'ja', createdAt: 'kapot', rank: 1 };
  const result = await openExamplesFile(file([good, { ...good }, null, 7, { key: '../x', content: 'a' }, { key: 'b', content: 5 }, { key: 'c', content: '', pages: ['http://voorbeeld.nl/a.jpg'] }]));
  expect(result).toEqual({ added: 1, known: 0, unreadable: 5 });
  const [row] = await db.examples.toArray();
  expect(row.why).toHaveLength(200);
  expect(row.consent).toBeUndefined();
  expect(row).not.toHaveProperty('rank');
  expect(Number.isNaN(row.createdAt.getTime())).toBe(false);
  expect(await openExamplesFile('{"assignment":{}}')).toBeNull();
  await expect(openExamplesFile(file([], 2))).rejects.toThrow(/nieuwere versie/);
});

it('opent een voorbeeldmap ook met Bestand openen op het startscherm, zonder opdracht te maken', async () => {
  const { container } = open('/');
  await screen.findByText('Verzonnen opdracht');
  expect(screen.queryByRole('button', { name: /voorbeeldmap/ })).toBeNull(); // pas zichtbaar als er iets in zit
  const input = container.querySelector('input[type=file]')!;
  const data = file([{ key: 'a', content: 'Goed', why: 'Van een collega' }]);
  fireEvent.change(input, { target: { files: [Object.assign(new File([data], 'Voorbeeldmap.json'), { text: async () => data })] } });
  await screen.findByRole('heading', { name: 'Van een collega' });
  expect(await db.assignments.count()).toBe(1);
});
