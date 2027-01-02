// @vitest-environment jsdom
// Een opmerking die een klasgenoot noemt, gaat niet ongemerkt op het blad. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import Results from '@/pages/Results';
import { db, type Judgement } from '../db';
import { getOwnJudgements } from '../effective-judgements';
import { importDataset } from '../exportImport';
import { exportFeedbackPDF } from '../export';

vi.mock('../export', async (original) => ({ ...await original<typeof import('../export')>(), exportFeedbackPDF: vi.fn(async () => true) }));

const date = new Date(2025, 0, 1);
const names = ['Lotte', 'Sem', 'Bilal'];
const text = (i: number) => ({ id: i + 1, assignmentId: 1, content: `Verzonnen ${i + 1}`, originalFilename: `${names[i]}.docx`, anonymizedName: `Tekst ${i + 1}`, createdAt: date });
const assignment = { id: 1, title: 'Verzonnen', genre: 'Betoog', createdAt: date, updatedAt: date };
const judgement = (over: Partial<Judgement>) => ({ assignmentId: 1, textAId: 1, textBId: 2, winner: 'A', raterId: 'rater-kim', raterName: 'Kim', createdAt: date, ...over }) as Judgement;

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
});
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  localStorage.setItem('raterName', 'Sam');
  await db.assignments.add(assignment);
  await db.texts.bulkAdd(names.map((_, i) => text(i)));
  await db.judgements.bulkAdd([[1, 2], [1, 3], [2, 3]].map(([textAId, textBId]) => judgement({ textAId, textBId, raterId: 'rater-sam', raterName: 'Sam' })));
  await db.texts.update(2, { remarks: [{ id: 'k', raterId: 'rater-kim', text: 'Net als Lotte', at: 1 }] });
  await db.texts.update(3, { remarks: [{ id: 's', raterId: 'rater-sam', text: 'sterk slot', at: 1 }] });
});
afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });

const download = async (tick: boolean) => {
  render(createElement(MemoryRouter, { initialEntries: ['/results/1'] }, createElement(Routes, null, createElement(Route, { path: '/results/:assignmentId', element: createElement(Results) }))));
  fireEvent.click(await screen.findByRole('button', { name: 'Leerlingfeedback' }));
  await screen.findByRole('dialog');
  if (tick) fireEvent.click(screen.getByRole('checkbox', { name: /^Toch op het blad van Sem/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));
  await vi.waitFor(() => expect(exportFeedbackPDF).toHaveBeenCalled());
  return vi.mocked(exportFeedbackPDF).mock.calls[0][0].flatMap(s => s.comments.map(c => c.text));
};

it('laat de opmerking van het blad, maar bewaart haar', async () => {
  expect(await download(false)).toEqual(['sterk slot']);
  expect((await db.texts.get(2))!.remarks).toMatchObject([{ text: 'Net als Lotte' }]);
});

it('zet haar er wel op als de docent dat aanvinkt', async () => {
  expect(await download(true)).toEqual(['sterk slot', 'Net als Lotte']);
});

it('vervangt bij opnieuw terugsturen een aangepaste opmerking, los of bij een keuze', async () => {
  const back = (remark: string, comment: string, at: number) => importDataset(new File([JSON.stringify({
    assignment, texts: names.map((_, i) => ({ ...text(i), remarks: i === 1 ? [{ id: 'k', raterId: 'rater-kim', text: remark, at }] : [] })),
    judgements: [judgement({ commentA: comment, createdAt: new Date(2025, 0, at) })],
  })], 'terug.json'));
  await back('Net als Lotte', 'Net als Lotte', 2);
  await back('Sterk begin', 'Goede opbouw', 3);
  expect((await db.texts.get(2))!.remarks).toMatchObject([{ text: 'Sterk begin' }]);
  const kim = getOwnJudgements(await db.judgements.toArray()).filter(j => j.raterId === 'rater-kim');
  expect(kim.map(j => j.commentA)).toEqual(['Goede opbouw']);
});

it('geeft een net getypte opmerking meteen een vinkje bij het veld en noemt wie geen blad krijgt', async () => {
  render(createElement(MemoryRouter, { initialEntries: ['/results/1'] }, createElement(Routes, null, createElement(Route, { path: '/results/:assignmentId', element: createElement(Results) }))));
  fireEvent.click(await screen.findByRole('button', { name: 'Leerlingfeedback' }));
  await screen.findByRole('dialog');
  const dialog = () => screen.getByRole('dialog').textContent;
  expect(dialog()).toContain('Door het weglaten geen blad voor: Sem (Tekst 2)');
  fireEvent.change(screen.getByLabelText(/^Opmerking bij Lotte/), { target: { value: 'beter dan Bilal' } });
  expect(dialog()).toContain('Door het weglaten geen blad voor: Lotte (Tekst 1), Sem (Tekst 2)');
  expect(dialog()).toContain('dus dit gaat niet op het blad');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Toch op het blad: opmerking bij Lotte (Tekst 1)' }));
  expect(dialog()).toContain('Het komt toch op het blad.');
  expect(dialog()).not.toContain('dus dit gaat niet op het blad');
  expect(dialog()).toContain('geen blad voor: Sem (Tekst 2)');
  expect(dialog()).not.toContain('Lotte (Tekst 1), Sem');
});
