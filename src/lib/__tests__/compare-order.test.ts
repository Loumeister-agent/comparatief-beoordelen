// @vitest-environment jsdom
// Scherm, knoppen en toetsen houden dezelfde volgorde. Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import Compare from '@/pages/Compare';
import { db } from '../db';
import { displayOrder } from '../display-order';

const texts = [1, 2].map(id => ({
  id, assignmentId: 1, content: `Verzonnen tekst ${id}`, originalFilename: `verzonnen${id}.txt`,
  anonymizedName: `Tekst ${id}`, createdAt: new Date(2025, 0, 1),
}));
// Eén beoordelaar die Tekst 1 links ziet en één die Tekst 2 links ziet
const name = (firstLeft: number) => Array.from({ length: 50 }, (_, i) => `Docent ${i}`)
  .find(n => displayOrder(texts[0], texts[1], `rater-${n.toLowerCase().replace(' ', '-')}`).left.id === firstLeft)!;

beforeAll(() => {
  window.scrollTo = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
});

beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  await db.assignments.add({ id: 1, title: 'Verzonnen opdracht', genre: 'Algemeen', createdAt: new Date(2025, 0, 1), updatedAt: new Date(2025, 0, 1) });
  await db.texts.bulkAdd(texts);
});

afterEach(() => { cleanup(); localStorage.clear(); });

describe.each([1, 2])('Tekst %i links', (firstLeft) => {
  it.each([
    ['knop links', 'left'], ['knop rechts', 'right'], ['toets A', 'left'], ['toets B', 'right'],
  ] as const)('%s kiest de tekst aan die kant', async (input, side) => {
    localStorage.setItem('raterName', name(firstLeft));
    const left = `Tekst ${firstLeft}`;
    const right = `Tekst ${3 - firstLeft}`;
    render(createElement(MemoryRouter, { initialEntries: ['/compare/1'] },
      createElement(Routes, null, createElement(Route, { path: '/compare/:assignmentId', element: createElement(Compare) }))));

    const buttons = await screen.findAllByRole('button', { name: /is beter/ });
    expect(buttons.map(b => b.textContent)).toEqual([`${left} is betertoets A`, `${right} is betertoets B`]);
    const comments = screen.getAllByLabelText(/Opmerking bij/);
    expect(comments.map(c => c.id)).toEqual([`comment-${firstLeft}`, `comment-${3 - firstLeft}`]);
    const body = document.body.textContent!;
    expect(body.indexOf(`Verzonnen tekst ${firstLeft}`)).toBeLessThan(body.indexOf(`Verzonnen tekst ${3 - firstLeft}`));
    fireEvent.change(comments[0], { target: { value: 'bij links' } });

    if (input.startsWith('knop')) fireEvent.click(buttons[side === 'left' ? 0 : 1]);
    else fireEvent.keyDown(window, { key: input.slice(-1).toLowerCase() });

    await waitFor(async () => expect(await db.judgements.count()).toBe(1));
    const [j] = await db.judgements.toArray();
    const chosen = side === 'left' ? firstLeft : 3 - firstLeft;
    expect(j.winner === 'A' ? j.textAId : j.textBId).toBe(chosen);
    expect(j.textAId === firstLeft ? j.commentA : j.commentB).toBe('bij links');
  });
});
