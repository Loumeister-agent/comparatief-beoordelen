// @vitest-environment jsdom
// Een late leerling krijgt een bestand en een nummer, zodat de naam niet in beeld staat. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { ManageStudentsDialog } from '@/components/ManageStudentsDialog';
import { SendBackDialog } from '@/components/SendBackDialog';
import { Toaster } from '@/components/ui/toaster';
import Upload from '@/pages/Upload';
import { db } from '../db';
import { toSendBack } from '../received';

const date = new Date(2026, 0, 5);
const setup = async (content: (i: number) => string) => {
  await db.assignments.add({ id: 1, title: 'Verzonnen', genre: 'Betoog', createdAt: date, updatedAt: date });
  await db.texts.bulkAdd([1, 2, 4].map(id => ({ id, assignmentId: 1, content: content(id), originalFilename: `v${id}.txt`, anonymizedName: `Tekst ${id}`, createdAt: date })));
};
const upload = () => render(createElement(MemoryRouter, { initialEntries: ['/upload/1'] }, createElement(Routes, null,
  createElement(Route, { path: '/upload/:assignmentId', element: createElement(Upload) }),
  createElement(Route, { path: '/', element: createElement('p', null, 'startscherm') }))));
const choose = (name: string, content: string) => {
  const file = new File([content], name, { type: 'text/plain' });
  fireEvent.change(document.querySelector('#file-upload')!, { target: { files: [file] } });
};

beforeAll(() => {
  window.scrollTo = vi.fn();
  File.prototype.text ??= function (this: File) { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsText(this); }); };
  Element.prototype.scrollIntoView = vi.fn(); // kent jsdom niet
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
});
beforeEach(() => Promise.all(db.tables.map(t => t.clear())));
afterEach(() => { cleanup(); localStorage.clear(); });

it('voegt een bestand toe na de laatste tekst en laat de rest staan', async () => {
  await setup(i => `Verzonnen tekst nummer ${i}`);
  const before = await db.texts.toArray();
  upload();
  await screen.findByText('Teksten toevoegen aan Verzonnen');
  choose('Fenna Verzonnen.txt', 'Ik vind de kantine te duur');
  await screen.findByText('Tekst 5');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Voeg toe' })).toHaveProperty('disabled', false));
  fireEvent.click(screen.getByRole('button', { name: 'Voeg toe' }));
  await screen.findByText('startscherm');
  const after = await db.texts.toArray();
  expect(after.slice(0, 3)).toEqual(before);
  expect(after[3]).toMatchObject({ assignmentId: 1, anonymizedName: 'Tekst 5', originalFilename: 'Fenna Verzonnen.txt', content: 'Ik vind de kantine te duur' });
  expect(await db.assignments.count()).toBe(1);
});

it('haalt de melding weg zodra de docent het herstelt', async () => {
  await setup(i => `Verzonnen tekst nummer ${i}`);
  render(createElement(Toaster));
  upload();
  await screen.findByText('Teksten toevoegen aan Verzonnen');
  fireEvent.submit(document.querySelector('form')!);
  await screen.findByText('Kies eerst een bestand');
  choose('Fenna Verzonnen.txt', 'Ik vind de kantine te duur');
  await waitFor(() => expect(screen.queryByText('Kies eerst een bestand')).toBeNull());
});

it('waarschuwt als het bestand al in de opdracht staat', async () => {
  await setup(i => `Verzonnen tekst nummer ${i}`);
  upload();
  await screen.findByText('Teksten toevoegen aan Verzonnen');
  choose('v2.txt', 'Verzonnen tekst nummer 2');
  await screen.findByText(/Mogelijk dubbel: \(bijna\) dezelfde tekst als Tekst 2, die al in de opdracht staat/);
});

it('biedt bij leerlingbeheer een bestand aan, maar niet als alles op papier is', async () => {
  const onAddFiles = vi.fn();
  const show = () => render(createElement(ManageStudentsDialog, { assignmentId: 1, assignmentTitle: 'Verzonnen', open: true, onOpenChange() {}, onUpdate() {}, onAddFiles }));
  await setup(() => 'tekst');
  show();
  fireEvent.click(await screen.findByRole('button', { name: 'Kies Word, foto of pdf' }));
  expect(onAddFiles).toHaveBeenCalledWith(1);
  expect(screen.getByText('Let op: deze naam zie je bij het vergelijken.')).toBeTruthy();
  cleanup();
  await db.texts.toCollection().modify({ content: '' });
  show();
  await screen.findByText('Huidige leerlingen (3)');
  expect(screen.queryByRole('button', { name: 'Kies Word, foto of pdf' })).toBeNull();
});

it('geeft het nummer van een verwijderde tekst niet opnieuw uit, en stuurt een eigen tekst niet terug naar de collega', async () => {
  await setup(i => `Verzonnen tekst nummer ${i}`);
  localStorage.setItem('terugsturen-1', 'ja');
  window.confirm = () => true;
  render(createElement(ManageStudentsDialog, { assignmentId: 1, assignmentTitle: 'Verzonnen', open: true, onOpenChange() {}, onUpdate() {}, onAddFiles() {} }));
  fireEvent.click(await screen.findByRole('button', { name: 'Tekst 4 verwijderen' }));
  await waitFor(async () => expect(await db.texts.count()).toBe(2));
  cleanup();
  upload();
  await screen.findByText('Teksten toevoegen aan Verzonnen');
  choose('Fenna Verzonnen.txt', 'Ik vind de kantine te duur');
  await screen.findByText('Tekst 5');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Voeg toe' })).toHaveProperty('disabled', false));
  fireEvent.click(screen.getByRole('button', { name: 'Voeg toe' }));
  await screen.findByText('startscherm');
  cleanup();
  render(createElement(SendBackDialog, { assignmentId: 1, onClose() {}, onFile() {} }));
  await screen.findByText(/Tekst 5 gaat niet mee, en de oordelen erover ook niet\. De app stuurt alleen teksten terug die zeker van je collega kwamen/);
  // Nog niets te sturen: dan ook geen leeg bestand
  screen.getByText('Er zijn nog geen oordelen om terug te sturen.');
  expect(screen.queryByRole('button', { name: 'Maak bestand' })).toBeNull();
  expect((await toSendBack(1)).texts.map(t => t.id)).toEqual([1, 2]);
});

it('stuurt een getypte late leerling van jezelf niet terug, ook niet bij een opdracht van voor deze versie', async () => {
  await setup(() => '');
  localStorage.setItem('terugsturen-1', 'ja');
  render(createElement(ManageStudentsDialog, { assignmentId: 1, assignmentTitle: 'Verzonnen', open: true, onOpenChange() {}, onUpdate() {}, onAddFiles() {} }));
  fireEvent.change(await screen.findByPlaceholderText('Naam van leerling'), { target: { value: 'Daan Verzonnen' } });
  fireEvent.click(screen.getByRole('button', { name: 'Toevoegen' }));
  await waitFor(async () => expect(await db.texts.count()).toBe(4));
  expect((await toSendBack(1)).left.map(t => t.anonymizedName)).toEqual(['Daan Verzonnen']);
});
