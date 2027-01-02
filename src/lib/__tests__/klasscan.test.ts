// @vitest-environment jsdom
// Een pdf met de hele klas: verdelen over leerlingen, aanpassen en opslaan. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Upload from '@/pages/Upload';
import { db } from '../db';
import { toJpeg } from '../photos';
import { everyPages, groupPages, toggleStart, usualSize } from '../split-scan';

const pages = vi.hoisted(() => ({ made: [] as Blob[] }));
vi.mock('../pdf', () => ({ readPdf: async () => pages.made }));

const sizes = (starts: boolean[]) => groupPages(starts, starts).map(g => g.length);

beforeEach(async () => {
  vi.stubGlobal('scrollTo', () => {});
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = () => {};
  localStorage.clear();
  await db.delete(); await db.open();
  pages.made = Array.from({ length: 7 }, (_, i) => new Blob([`blad ${i + 1}`], { type: 'image/jpeg' }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('schuift de bladen erna mee en laat de bladen ervoor staan', () => {
  const two = everyPages(8, 2);
  expect(sizes(two)).toEqual([2, 2, 2, 2]);
  const extra = toggleStart(two, 2, 2); // de eerste leerling schreef drie bladen
  expect(sizes(extra)).toEqual([3, 2, 2, 1]);
  expect(sizes(toggleStart(extra, 4, 2))).toEqual([3, 1, 2, 2]); // de tweede maar een
  expect(toggleStart(two, 0, 2)).toBe(two);
  expect(usualSize(extra)).toBe(2);
});

it('verdeelt een klasscan, onthoudt een aanpassing en bewaart per leerling de goede bladen', async () => {
  render(createElement(MemoryRouter, { initialEntries: ['/upload'] }, createElement(Routes, null,
    createElement(Route, { path: '/upload', element: createElement(Upload) }),
    createElement(Route, { path: '*', element: createElement('p', null, 'vergelijken') }))));
  fireEvent.change(screen.getByLabelText('Titel'), { target: { value: 'Scan 3B' } });
  fireEvent.change(document.getElementById('file-upload')!, { target: { files: [new File(['x'], 'Gedichten 3B.pdf')] } });
  fireEvent.click(await screen.findByRole('button', { name: 'Verder: verdeel over leerlingen' }));
  fireEvent.click(screen.getByRole('button', { name: '2' }));
  fireEvent.click(screen.getByRole('button', { name: /^Leerling 2.*Blad 3$/ })); // leerling 1 heeft drie bladen
  fireEvent.click(screen.getByRole('button', { name: 'Verdeel over 3 leerlingen' }));
  await screen.findByText(/^3 teksten gekozen$/);

  fireEvent.click(screen.getByRole('button', { name: 'Verdeling aanpassen' }));
  expect(screen.getByRole('button', { name: '2' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: /^hoort erbij.*Blad 7$/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Verdeel over 4 leerlingen' }));

  fireEvent.click(await screen.findByRole('button', { name: 'Verder: namen afdekken' }));
  fireEvent.click(screen.getByLabelText('Bovenste strook afdekken')); // jsdom kan geen beeld verven
  fireEvent.change(screen.getByLabelText('Tekst 2'), { target: { value: 'Noor Vink' } });
  fireEvent.click(screen.getByRole('button', { name: 'Start met vergelijken' }));
  await screen.findByText('vergelijken');
  await waitFor(async () => expect(await db.texts.count()).toBe(4));
  const texts = await db.texts.toArray();
  expect(texts.map(t => t.pages!.length)).toEqual([3, 2, 1, 1]);
  expect(texts.map(t => t.anonymizedName)).toEqual(['Tekst 1', 'Tekst 2', 'Tekst 3', 'Tekst 4']);
  expect(texts[1].originalFilename).toBe('Noor Vink');
  expect(texts[3].originalFilename).toBe('Scan blad 7.pdf'); // later nog te benoemen in Leerlingbeheer
});

it('blijft niet hangen als de browser geen antwoord geeft bij het omzetten van een beeld', async () => {
  vi.useFakeTimers();
  const canvas = { width: 10, height: 10, toBlob: () => {}, toDataURL: () => 'data:image/jpeg;base64,/9j/4AAQ' } as unknown as HTMLCanvasElement;
  const made = toJpeg(canvas);
  vi.advanceTimersByTime(5000);
  vi.useRealTimers();
  expect((await made).type).toBe('image/jpeg');
  expect(canvas.width).toBe(0);
});
