// @vitest-environment jsdom
// Het bord voor de klas: alleen wat de docent koos, zonder namen of plaats in de uitslag. Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import App from '@/App';
import { toast } from '@/hooks/use-toast';
import { db } from '../db';
import { boardNames, forBoard, shuffle } from '../board';

const date = new Date(2025, 0, 1);

beforeAll(() => {
  window.scrollTo = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
});
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  await db.assignments.add({ id: 1, title: 'Verzonnen opdracht', genre: 'Betoog', createdAt: date, updatedAt: date });
  await db.texts.bulkAdd(['Noor', 'Sem', 'Bilal', 'Fenna'].map((name, i) => ({
    id: i + 1, assignmentId: 1, content: `Verzonnen begin ${i + 1}. Groeten van ${name}.`, originalFilename: `${name}.docx`, anonymizedName: name, createdAt: date,
  })));
  await db.assignmentMeta.add({ assignmentId: 1, lessonPoint: 'Leg elk argument uit' });
});
afterEach(() => { cleanup(); sessionStorage.clear(); });

// De echte app met de geschiedenis van de browser, zodat ook de bewaking om de pagina's heen meedoet
const open = (path: string) => {
  window.history.pushState(null, '', path);
  render(createElement(App));
};
const at = () => window.location.pathname;
/** Terug of vooruit met de knop van de browser */
const go = (steps: number) => act(async () => {
  const arrived = new Promise(ok => window.addEventListener('popstate', ok, { once: true }));
  window.history.go(steps);
  await arrived;
});
const click = async (role: string, name: string | RegExp) => fireEvent.click(await screen.findByRole(role, { name }));
const NAMES = /Noor|Sem|Bilal|Fenna|Verzonnen opdracht/;

it('zet hooguit drie teksten zonder naam op het bord en komt via een leeg bord terug', async () => {
  open('/les/1');
  await screen.findByText('Zet de beamer pas aan als het bord in beeld is.');
  for (const name of [/^Noor/, /^Sem/, /^Fenna/]) await click('checkbox', name);
  expect((screen.getByRole('checkbox', { name: /^Bilal/ }) as HTMLButtonElement).disabled).toBe(true);
  await click('button', 'Toon op het bord');

  await screen.findByRole('region', { name: 'Tekst C' });
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Leg elk argument uit');
  expect(screen.getByText('Wat werkt hier, en waarom?')).toBeTruthy();
  for (const i of [1, 2, 4]) expect(document.body.textContent).toContain(`Verzonnen begin ${i}. Groeten van [naam].`);
  expect(document.body.innerHTML).not.toMatch(NAMES);
  expect(sessionStorage.getItem('bord')).not.toMatch(NAMES);

  await click('button', 'Toon alleen tekst B');
  expect(screen.queryByRole('region', { name: 'Tekst A' })).toBeNull();

  await click('button', 'Sluit bord');
  await screen.findByText(/Zet eerst de beamer uit/);
  expect(at()).toBe('/les/1');
  expect(document.body.innerHTML).not.toMatch(/Noor|Sem|Verzonnen|argument/);
  await click('button', 'Terug naar je voorbereiding');
  expect((await screen.findAllByRole('checkbox', { checked: true }))).toHaveLength(3); // de keuze staat er nog
});

it('toont ook alleen het lespunt', async () => {
  open('/les/1');
  await click('button', 'Toon op het bord');
  await screen.findByText('Waar zie je dit in je eigen tekst?');
  expect(screen.queryByRole('region', { name: /^Tekst/ })).toBeNull();
});

it('waarschuwt bij een naam in de woorden voor het bord', async () => {
  open('/les/1');
  fireEvent.change(await screen.findByLabelText(/^Lespunt/), { target: { value: 'Kijk hoe Noor begint' } });
  await screen.findByText(/hierin lijkt een leerling te staan/);
  await click('button', 'Toon op het bord');
  await screen.findByRole('heading', { name: 'Kijk hoe [naam] begint' });
});

it('dekt ook namen zonder hoofdletter af, en namen die in de klas ook een gewoon woord zijn', async () => {
  const text = (id: number, content: string, contentHtml?: string) => db.texts.update(id, { content, contentHtml });
  await text(1, 'Groetjes noor, noor@voorbeeld.nl', '<p>Groetjes noor, <a href="mailto:noor@voorbeeld.nl">mail</a></p><p><img alt="foto van Sem" src="data:,"></p>');
  await text(2, 'Ik vind sem leuk. Groeten van Fenna');
  await text(3, 'een fenna is een vergunning');
  await text(4, 'Zo is een fenna. Fenna zijn duur. Geschreven door Fenna');
  const names = boardNames(await db.texts.toArray());
  const shown = (await db.texts.toArray()).map(t => forBoard(t, names));
  expect(shown[0].contentHtml).not.toMatch(/noor|Sem|href/i);
  expect(shown.map(t => t.content)).toEqual([
    'Groetjes [naam], [mailadres]', 'Ik vind [naam] leuk. Groeten van [naam]',
    'een fenna is een vergunning', 'Zo is een fenna. [naam] zijn duur. Geschreven door [naam]',
  ]);
});

it('dekt op het bord en in een voorbeeld ook een naam of mailadres af dat in Word deels vet is', () => {
  const rows = ['Noor Vink.docx', 'Sem.docx'].map((originalFilename, i) => ({ id: i, assignmentId: 1, content: 'x', originalFilename, anonymizedName: `Tekst ${i}`, createdAt: date }));
  const contentHtml = '<p>Door <strong>n</strong>oor. Mail <b>noor.v</b>@voor<i>beeld.nl</i> of <a href="mailto:x">@noor<b>vink</b></a></p><p>Se</p><p>m</p>';
  const { body } = new DOMParser().parseFromString(forBoard({ content: '', contentHtml }, boardNames(rows)).contentHtml!, 'text/html');
  expect([...body.children].map(p => p.textContent)).toEqual(['Door [naam]. Mail [mailadres] of @[naam]', 'Se', 'm']);
});

it('laat een woord staan dat de halve klas gebruikt, maar geen naam vooraan een regel', () => {
  const row = (i: number, originalFilename: string, content: string) => ({ id: i, assignmentId: 1, content, originalFilename, anonymizedName: `Tekst ${i}`, createdAt: date });
  const rows = [row(1, 'waarom ik Bo.docx', 'Ik vind ik het bos mooi. noor ook.\nNoor'), row(2, 'Noor.docx', 'Ik denk dat ik noor ken'), row(3, 'Sem.docx', 'Nu ik dit weet'), row(4, 'Ali.docx', 'Als ik mag')];
  expect(forBoard(rows[0], boardNames(rows)).content).toBe('Ik vind ik het bos mooi. noor ook.\n[naam]');
});

it('dekt een achternaam af die ook een gewoon woord is', () => {
  const rows = ['tim de groot.docx', 'Noor.docx', 'Sem.docx', 'Ali.docx'].map((originalFilename, i) => ({ id: i, assignmentId: 1, content: i ? 'een groot huis' : 'Groetjes, Tim de Groot', originalFilename, anonymizedName: `Tekst ${i}`, createdAt: date }));
  expect(forBoard(rows[0], boardNames(rows)).content).toBe('Groetjes, [naam] de [naam]');
});

it('begint ook na de knop Volgende van de browser weer met een leeg scherm', async () => {
  open('/les/1');
  await click('button', 'Toon op het bord');
  await click('button', 'Sluit bord');
  await click('button', 'Terug naar je voorbereiding');
  await screen.findByLabelText(/^Lespunt/);
  await go(1);
  await click('button', 'Sluit bord');
  await screen.findByText(/Zet eerst de beamer uit/);
});

it('neemt na een eerder bord het nieuwe lespunt uit het klasbeeld over', async () => {
  await db.judgements.add({ assignmentId: 1, textAId: 1, textBId: 2, winner: 'A', commentA: 'Helder begin', raterId: 'sam', createdAt: date }); // zonder opmerking is er geen klasbeeld
  open('/les/1');
  await click('button', 'Toon op het bord');
  await click('button', 'Sluit bord');
  await click('button', 'Terug naar je voorbereiding');
  await click('button', 'Terug naar klasbeeld');
  await waitFor(() => expect(at()).toBe('/klasbeeld/1'));
  await db.assignmentMeta.update(1, { lessonPoint: 'Sluit sterk af' });

  await click('button', /Laat zien in de klas/);
  expect((await screen.findByLabelText<HTMLInputElement>(/^Lespunt/)).value).toBe('Sluit sterk af');
  await click('checkbox', /^Noor/);
  expect(screen.getByLabelText<HTMLInputElement>('Vraag aan de klas').value).toBe('Wat werkt hier, en waarom?');
});

it('toont zonder keuze een leeg bord, en na het verwijderen van de opdracht geen teksten', async () => {
  open('/bord');
  await click('button', 'Terug naar het startscherm');
  await waitFor(() => expect(at()).toBe('/'));
  cleanup();
  sessionStorage.setItem('bord', JSON.stringify({ from: '/les/9', question: 'Wat werkt hier?', assignmentId: 9, texts: ['tekst:1'] }));
  open('/bord');
  await screen.findByText('Wat werkt hier?');
  await waitFor(() => expect(screen.queryByRole('region', { name: /^Tekst/ })).toBeNull());
});

it('zet voor de jury twee verzonnen teksten op het bord, met drie vragen na elkaar', async () => {
  open('/jury');
  const shown = () => screen.getAllByRole('region', { name: /^Tekst/ }).map(r => r.textContent);
  await screen.findByRole('button', { name: 'Toon op het bord' });
  const prepared = shown();
  expect(new Set(prepared).size).toBe(2);
  await click('button', 'Toon op het bord');
  await screen.findByRole('button', { name: 'Toon alleen tekst A' });
  expect(shown()).toEqual(prepared);
  expect(document.body.textContent).toMatch(/Steek je hand op/);
  await click('button', 'Volgende vraag');
  expect(screen.getByRole('status').textContent).toMatch(/^Noem één verschil/);
  await click('button', 'Volgende vraag');
  expect((screen.getByRole('button', { name: 'Volgende vraag' }) as HTMLButtonElement).disabled).toBe(true);
  await click('button', 'Sluit bord');
  await screen.findByText(/Een goed antwoord is er niet/);
  expect(shown()).toEqual(prepared);
  expect(await db.judgements.count()).toBe(0);
});

it('toont na de jury bij terugbladeren eerst een leeg scherm voor de uitslag met namen, en één keer', async () => {
  await db.judgements.bulkAdd([[1, 2], [2, 3], [3, 4], [1, 4]].map(([textAId, textBId]) => ({ assignmentId: 1, textAId, textBId, winner: 'A' as const, raterId: 'sam', createdAt: date })));
  open('/results/1');
  await screen.findAllByText('Noor');
  cleanup();
  open('/readme');
  await click('link', 'De klas als jury');
  await click('button', 'Toon op het bord');
  await click('button', 'Sluit bord');
  await screen.findByText(/Een goed antwoord is er niet/);
  await go(-2); // de geschiedenis van de browser slaat bladzijden over
  expect(at()).toBe('/results/1');
  await screen.findByText(/Zet eerst de beamer uit/);
  expect(document.body.textContent).not.toMatch(NAMES);
  await go(1);
  await screen.findByRole('heading', { level: 1 }); // de handleiding heeft geen namen en houdt niet op
  expect(screen.queryByText(/Zet eerst de beamer uit/)).toBeNull();
  await go(-1);
  await click('button', 'Ga verder');
  await screen.findAllByText('Noor');
  await go(1);
  await go(-1);
  await screen.findAllByText('Noor');
});

it('houdt na het lesbord elke pagina met namen achter het lege scherm, ook bij terug, vooruit en verversen', async () => {
  for (const path of ['/', '/upload', '/upload/1', '/compare/1', '/results/1', '/discuss/1', '/klasbeeld/1', '/in-de-les', '/voorbeelden', '/les', '/les/1', '/bestaat-niet']) {
    open('/klasbeeld/1');
    cleanup();
    sessionStorage.clear();
    open('/les/1');
    await click('button', 'Toon op het bord');
    await screen.findByText('Waar zie je dit in je eigen tekst?');
    cleanup(); // verversen, of een ander adres in dit tabblad
    open(path);
    await screen.findByText(/Zet eerst de beamer uit/);
    expect(document.body.textContent, path).not.toMatch(NAMES);
    cleanup();
  }
  open('/klasbeeld/1');
  cleanup();
  open('/bord');
  await go(-1);
  await screen.findByText(/Zet eerst de beamer uit/);
  await go(1); // vooruit: het bord staat weer aan
  await click('button', 'Sluit bord');
  await screen.findByText(/Zet eerst de beamer uit/);
  expect(document.body.textContent).not.toMatch(NAMES);
});

it('kijkt opnieuw als de browser een bewaarde pagina terugzet, en laat die tot dan verborgen', async () => {
  open('/les/1');
  await screen.findByRole('checkbox', { name: /^Noor/ });
  act(() => { toast({ title: 'Overgeslagen: Noor.xyz' }); });
  await screen.findByText('Overgeslagen: Noor.xyz');
  act(() => { window.dispatchEvent(new Event('pagehide')); });
  expect(document.documentElement.style.visibility).toBe('hidden');
  sessionStorage.setItem('bord', JSON.stringify({ from: '/jury', texts: [], open: true })); // intussen stond het bord aan
  act(() => { window.dispatchEvent(new Event('pageshow')); });
  expect(document.documentElement.style.visibility).toBe('');
  expect(document.body.textContent).toMatch(/Zet eerst de beamer uit/);
  expect(document.body.textContent).not.toMatch(NAMES);
});

it('zet elke tekst even vaak op elke plek', () => {
  const first = Array.from({ length: 3000 }, () => shuffle(['a', 'b', 'c'])[0]);
  for (const x of ['a', 'b', 'c']) expect(first.filter(f => f === x).length / 3000).toBeCloseTo(1 / 3, 1);
});

it('heeft een eigen tab voor de les, met je opdracht en weer terug, en oude adressen blijven werken', async () => {
  await db.assignments.add({ id: 2, title: 'Nieuwere opdracht', genre: 'Betoog', createdAt: new Date(2025, 0, 2), updatedAt: date });
  await db.assignments.add({ id: 3, title: 'Nog niets vergeleken', genre: 'Betoog', createdAt: new Date(2025, 0, 3), updatedAt: date });
  await db.judgements.bulkAdd([1, 2].map(assignmentId => ({ assignmentId, textAId: 1, textBId: 2, winner: 'A' as const, raterId: 'sam', createdAt: date })));
  open('/');
  await click('link', 'In de les');
  await screen.findByRole('heading', { level: 1, name: 'In de les' });
  expect(screen.getByRole('link', { name: 'In de les' }).getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('link', { name: /^Klasbeeld/ }).getAttribute('href')).toBe('/klasbeeld/2'); // de nieuwste met keuzes
  cleanup();
  open('/in-de-les?opdracht=1');
  await click('link', /^Laat zien in de klas/);
  await click('button', 'Toon op het bord');
  await click('button', 'Sluit bord');
  await click('button', 'Terug naar je voorbereiding');
  await click('button', 'Terug naar In de les');
  await waitFor(() => expect(window.location.search).toBe('?opdracht=1'));
  await click('link', /^Voorbeeldmap/); // de keuze blijft, ook zonder ?opdracht in het adres
  await click('button', 'Terug naar In de les');
  expect((await screen.findByRole('link', { name: /^Klasbeeld/ })).getAttribute('href')).toBe('/klasbeeld/1');
  cleanup();
  open('/in-de-les'); // nog steeds de gekozen opdracht, tot een nieuwere de eerste keuze krijgt
  expect((await screen.findByRole('link', { name: 'Resultaten' })).getAttribute('href')).toBe('/results/1');
  cleanup();
  await db.judgements.add({ assignmentId: 3, textAId: 1, textBId: 2, winner: 'A', raterId: 'sam', createdAt: date });
  open('/in-de-les');
  expect((await screen.findByRole('link', { name: 'Resultaten' })).getAttribute('href')).toBe('/results/3');
  cleanup();
  open('/les/1?menu'); // ververst
  await screen.findByRole('button', { name: 'Terug naar In de les' });
  cleanup();
  open('/klasbeeld/1');
  await click('button', 'Terug naar In de les');
  await click('link', /^De klas als jury/);
  await click('button', 'Terug naar In de les');
  await click('link', 'Beoordelen');
  await screen.findByRole('heading', { name: 'Je opdrachten' });
});

it('biedt zonder opdracht de jury en de voorbeeldmap aan', async () => {
  await db.assignments.clear();
  open('/in-de-les');
  await screen.findByText(/^Vergelijk eerst een paar teksten/);
  expect(screen.getAllByRole('link').map(l => l.getAttribute('href'))).toEqual(['/', '/in-de-les', '/readme', '/jury', '/voorbeelden']);
});
