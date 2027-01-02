// @vitest-environment jsdom
// Twee klassen naast elkaar: de koppeling, de opslag in beide opdrachten en het scherm. Alle teksten en namen zijn verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import Classes from '@/pages/Classes';
import { gradeCurve } from '../anchor-grading';
import { countNotBackedUp, markBackedUp, saveToFile } from '../backup';
import { marksOf } from '../choices-link';
import { changeBetween, type Choice, compareStudents, fitShift, linkClasses, loadClass, mergeBetween, nextBetween, readBetween, resolveBetween, verdictOf } from '../class-link';
import { type BetweenChoice, db } from '../db';
import { sameLook } from '../display-order';
import { exportDataset, exportTextsOnly, importDataset } from '../exportImport';

const N = 12;
/** Vaste "toevallige" reeks, zodat de test altijd hetzelfde doet */
const noise = (seed: number) => { const x = Math.sin(seed * 12.9898) * 43758.5453; return x - Math.floor(x); };
const beats = (a: number, b: number, seed: number) => noise(seed) < 1 / (1 + Math.exp(b - a));
const createdAt = new Date(2026, 0, 1);

/** Klas met 12 teksten die elk met alle andere zijn vergeleken; hoe hoger het nummer, hoe beter */
async function addClass(id: number, title: string) {
  await db.assignments.add({ id, title, genre: 'Betoog', createdAt: new Date(2026, 0, id), updatedAt: createdAt });
  const texts = Array.from({ length: N }, (_, i) => ({
    id: id * 100 + i, assignmentId: id, content: `${title} verhaal ${i}`, originalFilename: `${id}-${i}.txt`, anonymizedName: `Tekst ${i + 1}`, createdAt,
  }));
  await db.texts.bulkAdd(texts);
  const judgements = texts.flatMap((a, i) => texts.slice(i + 1).map((b, k) => ({
    assignmentId: id, textAId: a.id, textBId: b.id, winner: beats(i * 0.5, (i + k + 1) * 0.5, id * 1000 + i * 50 + k) ? 'A' as const : 'B' as const, raterId: 'rater-sam', createdAt,
  })));
  await db.judgements.bulkAdd(judgements);
}

/** Keuzes tussen de klassen, waarbij de tweede klas zoveel beter is */
async function choices(ahead: number, count: number): Promise<BetweenChoice[]> {
  const [first, second] = [(await loadClass(1))!, (await loadClass(2))!];
  const [marksA, marksB] = [await marksOf(first.texts), await marksOf(second.texts)];
  const done: Choice[] = [];
  return Array.from({ length: count }, (_, i) => {
    const { a, b } = nextBetween(first.graded!.bt, second.graded!.bt, done)!;
    const won = beats((a % 100) * 0.5, (b % 100) * 0.5 + ahead, 7000 + i);
    done.push({ a, b, won: won ? 1 : 0 });
    return { a: marksA[a % 100], b: marksB[b % 100], winner: won ? 'A' : 'B', raterId: 'rater-sam', at: 1000 + i };
  });
}

const resolved = async (list: BetweenChoice[]) => {
  const [first, second] = [(await loadClass(1))!, (await loadClass(2))!];
  const byMark = async (texts: typeof first.texts) => new Map((await marksOf(texts)).map((m, i) => [m, texts[i].id!]));
  return { first: first.graded!, second: second.graded!, between: resolveBetween(list, await byMark(first.texts), await byMark(second.texts)) };
};

/** Het bestand dat de app zou downloaden */
const fileOf = async (make: () => Promise<unknown>) => {
  let content = '';
  const Real = globalThis.Blob;
  globalThis.Blob = class extends Real { constructor(parts: BlobPart[], options?: BlobPropertyBag) { super(parts, options); content = String(parts[0]); } };
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  await make();
  globalThis.Blob = Real;
  return content;
};
const asFile = (content: string) => new File([content], 'klas.json');

beforeAll(() => {
  window.scrollTo = vi.fn();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
  HTMLAnchorElement.prototype.click = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.hasPointerCapture = vi.fn();
});
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  localStorage.setItem('raterName', 'Sam');
  await addClass(1, 'Klas Geel');
  await addClass(2, 'Klas Blauw');
});
afterEach(() => { cleanup(); localStorage.clear(); });

it('vindt de afstand tussen twee klassen en zegt er niet meer over dan kan', async () => {
  const at = async (ahead: number, count: number) => {
    const { first, second, between } = await resolved(await choices(ahead, count));
    return linkClasses(first, second, between);
  };
  const better = await at(3, 40);
  expect(better.shift).toBeGreaterThan(1.5);
  // Beide klassen kregen gemiddeld een 7, dus gelijk werk kreeg in de betere klas een lager cijfer
  expect(better).toMatchObject({ verdict: 'differs' });
  expect(better.difference).toBeLessThan(-0.5);
  expect((await at(0, 40)).error).toBeLessThan((await at(0, 10)).error);
  expect([verdictOf(0.1, 0.6), verdictOf(0.1, 1), verdictOf(-0.9, 0.5)]).toEqual(['holds', 'open', 'differs']);
});

it('geeft dezelfde afstand met de klassen omgewisseld', async () => {
  const { first, second, between } = await resolved(await choices(1, 20));
  const [one, other] = [linkClasses(first, second, between), linkClasses(second, first, between.map(c => ({ a: c.b, b: c.a, won: 1 - c.won })))];
  expect(other.shift).toBeCloseTo(-one.shift, 5);
  expect(other.difference).toBeCloseTo(-one.difference, 1);
  expect(other.margin).toBeCloseTo(one.margin, 5);
});

it('blijft rekenen als één klas altijd wint', () => {
  const ids = [[1, 2], [3, 4]];
  const between = [1, 2].flatMap(a => [3, 4].map(b => ({ a, b, won: 0 })));
  const { shift, error } = fitShift(ids[0], ids[1], [], between);
  expect(shift).toBeGreaterThan(1);
  expect(Number.isFinite(shift) && Number.isFinite(error)).toBe(true);
});

it('spreidt de keuzes over de teksten in plaats van steeds dezelfde te tonen', async () => {
  const list = await choices(0, N);
  const times = (mark: string) => list.filter(c => c.a === mark || c.b === mark).length;
  expect(Math.max(...list.flatMap(c => [times(c.a), times(c.b)]))).toBeLessThanOrEqual(2);
});

it('zegt alleen wie van twee leerlingen hoger staat als dat duidelijk is', async () => {
  const { first, second, between } = await resolved(await choices(0, 40));
  const link = linkClasses(first, second, between);
  const order = (c: typeof first) => c.bt.map(r => r.textId); // hoog naar laag
  expect(compareStudents(first, second, link, order(first)[0], order(second)[N - 1])!.better).toBe('a');
  expect(compareStudents(first, second, link, order(first)[N - 1], order(second)[0])!.better).toBe('b');
  const middle = nextBetween(first.bt, second.bt, [])!;
  expect(compareStudents(first, second, link, middle.a, middle.b)!.better).toBeNull();
});

it('noemt voorbij de sterkste of zwakste tekst geen cijfer, maar een grens met een open kant', async () => {
  const { first, second, between } = await resolved(await choices(0, 40));
  const link = linkClasses(first, second, between);
  const [best, worst, middle] = [second.bt[0], second.bt[N - 1], second.bt[N / 2]].map(r => r.textId);
  const [a, top, bottom] = [first.bt[0].textId, Math.max(...first.shown), Math.min(...first.shown)];
  const at = (shift: number, b: number, own = first) => compareStudents(own, second, { ...link, shift }, a, b)!.converted;

  const above = at(8, best)!; // ver voorbij de sterkste
  expect(above).toMatchObject({ bound: 'atLeast', openHigh: true, openLow: false });
  expect(above.grade).toBeCloseTo(top, 1);
  expect(at(-8, worst)).toMatchObject({ bound: 'atMost', openLow: true, openHigh: false });
  expect(at(-8, worst)!.grade).toBeCloseTo(bottom, 1);
  expect(at(0, middle)).toMatchObject({ bound: undefined, openLow: false, openHigh: false });
  // Net voorbij de sterkste: de ondergrens van de marge, dus lager dan het hoogste cijfer van de klas
  const just = at(Math.max(...first.bt.map(r => r.theta)) - second.bt[0].theta + 0.01, best)!;
  expect(just.bound).toBe('atLeast');
  expect(just.grade).toBeLessThan(top);
  // Rekenruis net onder de grens telt niet als open
  expect(at(8, best, { ...first, grading: { ...first.grading, max: gradeCurve(first.bt, first.anchors, first.grading)(first.bt[0].theta) + 0.01 } })!.bound).toBeUndefined();
  // Hoger dan het hoogst mogelijke cijfer bestaat niet, dus dan is het gewoon bekend
  expect(at(8, best, { ...first, grading: { ...first.grading, max: 7.5 } })).toMatchObject({ grade: 7.5, openHigh: false, bound: undefined });
});

it('staat in beide opdrachten, overleeft een back-up en verandert geen uitslag', async () => {
  const before = await Promise.all([1, 2].map(async id => (await loadClass(id))!.graded!.shown));
  await Promise.all([1, 2].map(id => markBackedUp(id)));
  const list = await choices(1, 20);
  await changeBetween([1, 2], own => mergeBetween(own, list));
  expect(await Promise.all([1, 2].map(async id => (await loadClass(id))!.graded!.shown))).toEqual(before);
  expect(await countNotBackedUp(1)).toBe(20);

  // "Stuur terug" bevat ze niet, dus telt niet als back-up
  await fileOf(() => saveToFile(1, { settings: false }));
  expect(await countNotBackedUp(1)).toBe(20);
  const files = [await fileOf(() => saveToFile(1)), await fileOf(() => exportDataset(2))];
  expect(await countNotBackedUp(1)).toBe(0);
  // Een collega krijgt ze niet
  expect(JSON.parse(await fileOf(() => exportTextsOnly(1))).assignmentMeta).toBeUndefined();

  // Andere id's na het terugzetten; de keuzes vinden hun tekst terug
  await Promise.all(db.tables.map(t => t.clear()));
  await db.assignments.add({ id: 50, title: 'Iets anders', genre: 'Brief', createdAt, updatedAt: createdAt });
  await db.texts.add({ id: 900, assignmentId: 50, content: 'x', originalFilename: 'x', anonymizedName: 'x', createdAt });
  const restored: number[] = [];
  for (const file of files) restored.push((await importDataset(asFile(file))).assignmentId);
  const [first, second] = [(await loadClass(restored[0]))!, (await loadClass(restored[1]))!];
  expect([first.graded!.shown, second.graded!.shown]).toEqual(before);
  expect(first.between).toEqual(list);
  const byMark = async (texts: typeof first.texts) => new Map((await marksOf(texts)).map((m, i) => [m, texts[i].id!]));
  expect(resolveBetween(second.between, await byMark(first.texts), await byMark(second.texts))).toHaveLength(20);
});

it('voegt een back-up samen met de keuzes die er al staan', async () => {
  const list = await choices(0, 6);
  await changeBetween([1], () => list.slice(0, 4));
  const file = await fileOf(() => exportDataset(1));
  await changeBetween([1], () => list.slice(2, 6));
  expect(await importDataset(asFile(file))).toMatchObject({ isNew: false, newBetween: 2 });
  expect((await loadClass(1))!.between).toEqual(list);
  expect(await importDataset(asFile(file))).toMatchObject({ newBetween: 0 });
});

it('neemt uit een bestand alleen kloppende keuzes over', () => {
  const good = { a: '0000aaaa', b: '0000bbbb', winner: 'A', raterId: 'rater-sam', at: 5 };
  expect(readBetween([good, null, { ...good, a: '<img>' }, { ...good, winner: 'C' }, { ...good, at: 'nu' }, { ...good, b: good.a }, { ...good, at: Date.now() + 2 * 86_400_000 }, { ...good, extra: 1 }]))
    .toEqual([good, good]);
  expect(readBetween('x')).toEqual([]);
});

const open = () => render(createElement(MemoryRouter, { initialEntries: ['/klassen/1'] }, createElement(Routes, null,
  createElement(Route, { path: '/klassen/:assignmentId', element: createElement(Classes) }))));
const button = (name: string | RegExp) => screen.findByRole('button', { name });

it('vraagt of de opdracht gelijk was, laat blind kiezen en bewaart elke keuze', async () => {
  open();
  const start = await button('Start met vergelijken');
  expect(start).toHaveProperty('disabled', true);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(start);
  await screen.findByText('Welke tekst is beter?');
  // Niets op het scherm zegt uit welke klas of van wie een tekst is, of welk cijfer hij kreeg
  expect(screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)).toEqual(['Tekst A', 'Tekst B']);
  expect(document.body.textContent).not.toMatch(/\d,\d/);
  fireEvent.click(await button(/^Tekst A is beter/));
  await screen.findByText(/2 van 20/);
  expect((await loadClass(1))!.between).toHaveLength(1);
  expect((await loadClass(2))!.between).toEqual((await loadClass(1))!.between);
  fireEvent.click(await button('Vorige'));
  await screen.findByText(/1 van 20/);
  expect((await loadClass(2))!.between).toHaveLength(0);
});

it('toont na twintig keuzes een antwoord met de onzekerheid', async () => {
  const list = await choices(3, 20);
  await changeBetween([1, 2], () => list);
  open();
  await screen.findByText('Klas Blauw kreeg waarschijnlijk lagere cijfers voor gelijk werk');
  await screen.findByText(/^Ongeveer \d,\d lager, ergens tussen/);
  await button('Nog 10 keuzes');
});

it('vergelijkt de klassen niet als er een nog geen cijfers heeft', async () => {
  await db.assignments.update(2, { comparisonsPerText: 7 });
  await db.judgements.where('assignmentId').equals(2).filter(j => (j.textAId + j.textBId) % 2 === 0).delete();
  open();
  await screen.findByText(/Nog niet zover: Klas Blauw\./);
  expect(screen.queryByRole('button', { name: 'Start met vergelijken' })).toBeNull();
  await waitFor(() => screen.getByText('Twee leerlingen naast elkaar'));
});

it('laat opmaak alleen zien als beide teksten die hebben, want anders is de klas te herkennen', () => {
  expect(sameLook('<b>x</b>', undefined)).toEqual([undefined, undefined]);
  expect(sameLook('<b>x</b>', '<i>y</i>')).toEqual(['<b>x</b>', '<i>y</i>']);
  expect(sameLook('<img src="data:x">', undefined)).toEqual(['<img src="data:x">', undefined]);
});

it('geeft op een steile cijferlijn een bredere marge, en nooit een cijfer buiten de grenzen van die klas', async () => {
  const { first, second, between } = await resolved(await choices(1, 20));
  const row = (c: typeof second) => linkClasses(first, c, between).rows[0];
  const sorted = [...second.bt].sort((x, y) => x.theta - y.theta);
  const steep = { ...second, anchors: [{ textId: sorted[3].textId, grade: 4 }, { textId: sorted[8].textId, grade: 9 }] };
  expect(row(steep).high - row(steep).low).toBeGreaterThan(row(second).high - row(second).low);
  for (const r of linkClasses(first, { ...second, grading: { ...second.grading, min: 6, max: 7 } }, between).rows) {
    expect(Math.min(r.low, r.grade)).toBeGreaterThanOrEqual(6);
    expect(Math.max(r.high, r.grade)).toBeLessThanOrEqual(7);
  }
});
