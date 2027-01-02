// @vitest-environment jsdom
// Oud en nieuw blind vergelijken, zonder dat de uitslag verandert. Alle teksten en namen zijn verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { isReceived, openDataset } from '../shared-file';
import { SendBackDialog } from '@/components/SendBackDialog';
import { TextCard } from '@/components/compare/TextCard';
import Revisions from '@/pages/Revisions';
import Upload from '@/pages/Upload';
import { countNotBackedUp, markBackedUp } from '../backup';
import { calculateBradleyTerry } from '../bradley-terry';
import { db, type Revision, type Text } from '../db';
import { exportDataset, exportTextsOnly, importDataset } from '../exportImport';
import { blindPair, mergeRevision, namesInNew, readRevision, suggestText } from '../revision';
import { inRouter } from './in-router';

const createdAt = new Date(2025, 0, 1);
const revision = (n: number, extra: Partial<Revision> = {}): Revision => ({ content: `Herschreven ${n}`, at: 1000, choices: [], ...extra });

beforeAll(() => {
  window.scrollTo = vi.fn();
  window.confirm = () => true;
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
  HTMLAnchorElement.prototype.click = vi.fn();
});
beforeEach(async () => {
  await Promise.all(db.tables.map(t => t.clear()));
  localStorage.setItem('raterName', 'Sam');
  await db.assignments.add({ id: 1, title: 'Verzonnen', genre: 'Betoog', createdAt, updatedAt: createdAt });
  await db.texts.bulkAdd([1, 2, 3, 4].map(id => ({
    id, assignmentId: 1, content: `Eerste ${id}`, originalFilename: `v${id}.txt`, anonymizedName: `Tekst ${id}`, createdAt, ...(id < 4 && { revision: revision(id) }),
  })));
  await db.judgements.bulkAdd([[1, 2], [2, 3], [3, 4]].map(([textAId, textBId]) => ({ assignmentId: 1, textAId, textBId, winner: 'A' as const, raterId: 'rater-sam', createdAt })));
});
afterEach(() => { cleanup(); localStorage.clear(); });

const open = () => render(createElement(MemoryRouter, { initialEntries: ['/oud-nieuw/1'] }, createElement(Routes, null,
  createElement(Route, { path: '/oud-nieuw/:assignmentId', element: createElement(Revisions) }))));
const click = async (name: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name }));
const choices = async () => (await db.texts.toArray()).map(t => t.revision?.choices.map(c => c.better).join());
/** Kiest de versie met dit woord erin; zo weet de test wat links stond */
const pick = (word: string) => {
  const sheet = screen.getByText(new RegExp(`^${word} \\d`)).closest('.rounded-lg, [class*=px-5]')!;
  return click(new RegExp(`^${sheet.querySelector('h3')!.textContent} is beter`));
};
/** Het bestand dat de app zou downloaden */
const fileOf = async (make: () => Promise<unknown>) => {
  let content = '';
  const Real = globalThis.Blob; // jsdom kent Blob.text niet
  globalThis.Blob = class extends Real { constructor(parts: BlobPart[], options?: BlobPropertyBag) { super(parts, options); content = String(parts[0]); } };
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  await make();
  globalThis.Blob = Real;
  return content;
};

it('laat blind kiezen, onthult pas na de laatste keuze en laat oordelen en uitslag staan', async () => {
  const outcome = async () => calculateBradleyTerry(await db.texts.toArray(), await db.judgements.toArray(), 0.1);
  const before = await outcome();
  open();
  for (const [i, word] of ['Herschreven', 'Eerste'].entries()) {
    await screen.findByText(`Oud en nieuw • ${i + 1} van 3`);
    expect(document.body.textContent).not.toMatch(/Tekst \d|v\d|Oud(?! en)/); // ook niet over wie het gaat
    await pick(word);
    await screen.findByText(`Oud en nieuw • ${i + 2} van 3`);
  }
  await click(/^Gelijkwaardig/);
  await screen.findByText('Dat was de laatste');
  expect(screen.queryByRole('table')).toBeNull();
  expect(await choices()).toEqual(['new', 'old', 'equal', undefined]);

  await click('Vorige'); // een vergissing bij de laatste keuze herstel je vóór de uitkomst
  await pick('Herschreven');
  await screen.findByText('Dat was de laatste');
  await click('Bekijk uitkomst');
  expect((await screen.findAllByRole('row')).slice(1).map(r => r.textContent)).toEqual(['Tekst 1v1nieuwe versie', 'Tekst 2v2oude versie', 'Tekst 3v3nieuwe versie']);
  expect(await outcome()).toEqual(before);
  expect(await db.judgements.count()).toBe(3);
});

it('geeft niets weg: wisselende kant, geen nummer, en geen opmaak bij maar één versie', async () => {
  const text = (id: number): Text => ({ id, assignmentId: 1, content: 'oud', contentHtml: '<p>oud</p>', originalFilename: '', anonymizedName: `Tekst ${id}`, createdAt, revision: revision(id) });
  const pairs = Array.from({ length: 400 }, (_, i) => blindPair(text(i + 1), 'rater-sam'));
  const left = pairs.filter(p => p.leftIsOld).length;
  expect(left).toBeGreaterThan(160);
  expect(left).toBeLessThan(240);
  expect(pairs[0].left).toMatchObject({ id: undefined, anonymizedName: 'Versie A', contentHtml: undefined });
  expect(blindPair(text(1), 'rater-sam')).toEqual(pairs[0]); // na verversen staat alles nog zo
});

it('neemt versies en keuzes mee in een back-up, en laat een collega blanco beginnen', async () => {
  const sam = { raterId: 'rater-sam', raterName: 'Sam', better: 'new' as const, at: 2000 };
  await db.texts.update(1, { revision: revision(1, { choices: [sam] }) });
  const backup = await fileOf(() => exportDataset(1));
  const shared = await fileOf(() => exportTextsOnly(1));
  expect(JSON.parse(shared).texts[0].revision).toMatchObject({ content: 'Herschreven 1', choices: [] });

  // De collega koos ook, en stuurt het bestand terug
  const back = JSON.parse(backup);
  back.texts[0].revision.choices = [{ raterId: 'rater-robin', raterName: 'Robin', better: 'old', at: 3000 }];
  const result = await importDataset(new File([JSON.stringify(back)], 'terug.json'));
  expect(result).toMatchObject({ isNew: false, newRevisions: 1, revisionsSkipped: 0 });
  expect((await db.texts.get(1))?.revision?.choices.map(c => c.raterName)).toEqual(['Sam', 'Robin']);
  expect(await db.judgements.count()).toBe(3);

  await Promise.all(db.tables.map(t => t.clear()));
  await importDataset(new File([backup], 'back-up.json'));
  expect((await db.texts.toArray()).map(t => t.revision)).toEqual([revision(1, { choices: [sam] }), revision(2), revision(3), undefined].map(r => r && { contentHtml: undefined, ...r }));
});

it('herinnert aan een back-up na een nieuwe keuze', async () => {
  await markBackedUp(1);
  expect(await countNotBackedUp(1)).toBe(0);
  open();
  await click(/^Gelijkwaardig/);
  await waitFor(async () => expect(await countNotBackedUp(1)).toBe(1));
});

it('leest een bestand streng, en de laatst toegevoegde versie blijft', () => {
  expect(readRevision({ content: 'x' })).toBeUndefined();
  expect(readRevision({ content: '', at: 1, choices: [], pages: ['https://fout.example/x.jpg'] })).toBeUndefined();
  expect(readRevision({ content: 'x', at: 1, choices: [null, { raterId: 'r', better: 'top', at: 1 }] })).toEqual({ content: 'x', contentHtml: undefined, at: 1, choices: [] });
  expect(readRevision({ content: '', contentHtml: '<img src="data:x">', at: 1, choices: [] })).toBeDefined();
  const old = revision(1), newer = revision(2, { at: 2000 });
  expect(mergeRevision(old, newer)).toBe(newer);
  expect(mergeRevision(newer, old)).toBe('older');
  expect(mergeRevision(old, undefined)).toBe('same');
  expect(mergeRevision(old, { ...old })).toBe('same');
  // Allebei dezelfde tekst toegevoegd: geen keuze gaat verloren, wie ook de laatste was
  const by = (raterId: string, at: number) => revision(1, { at, choices: [{ raterId, better: 'new', at }] });
  for (const [a, b] of [[1000, 2000], [2000, 1000]]) expect(mergeRevision(by('sam', a), by('robin', b))).toMatchObject({ at: 2000, choices: [{ raterId: 'sam' }, { raterId: 'robin' }] });
  // Twee Word-bestanden met alleen een foto zijn niet dezelfde tekst
  expect(mergeRevision(revision(1, { content: '\n\n' }), revision(1, { content: '\n\n', at: 2000 }))).toMatchObject({ at: 2000 });
  expect(mergeRevision(revision(1, { content: '\n\n', at: 2000 }), revision(1, { content: '\n\n' }))).toBe('older');
  // Foto's die eerder ontbraken komen er alsnog bij
  const photo = (n: number) => revision(1, { content: '', pages: Array.from({ length: n }, () => new Blob(['x'])) });
  expect(mergeRevision(photo(1), photo(2))).toMatchObject({ pages: { length: 2 } });
  expect(mergeRevision(photo(2), photo(1))).toBe('same');
});

it('zet een weggehaalde versie niet terug, en meldt het als eigen keuzes vervallen', async () => {
  const file = async (change: (data: { texts: { revision: Revision }[] }) => void) => {
    const data = JSON.parse(await fileOf(() => exportDataset(1)));
    change(data);
    return new File([JSON.stringify(data)], 'terug.json');
  };
  const before = await file(() => {});
  const newer = await file(d => { d.texts[1].revision = revision(9, { at: 5000 }); });
  await db.texts.update(2, { revision: revision(2, { choices: [{ raterId: 'rater-sam', better: 'new', at: 2000 }] }) });
  open();
  await click('Hoort niet bij elkaar'); // de eerste: Tekst 1
  await waitFor(async () => expect((await db.texts.get(1))?.revision).toBeUndefined());
  expect(await importDataset(before)).toMatchObject({ newRevisions: 0, revisionsReplaced: 0, revisionsRemoved: 1 });
  expect((await db.texts.get(1))?.revision).toBeUndefined();
  expect(await importDataset(newer)).toMatchObject({ newRevisions: 1, revisionsReplaced: 1 });

  // Per ongeluk weggehaald en opnieuw toegevoegd: de keuze van de collega telt gewoon mee
  await db.texts.update(1, { revision: revision(1, { at: 9000 }) });
  const returned = await file(d => { d.texts[0].revision = revision(1, { choices: [{ raterId: 'rater-robin', better: 'old', at: 3000 }] }); });
  expect(await importDataset(returned)).toMatchObject({ newRevisions: 1, revisionsRemoved: 0 });
  expect((await db.texts.get(1))?.revision).toMatchObject({ at: 9000, choices: [{ raterId: 'rater-robin' }] });
});

it('laat een collega ook alleen keuzes tussen oud en nieuw terugsturen, als bestand', async () => {
  await db.judgements.clear();
  await db.texts.update(1, { revision: revision(1, { choices: [{ raterId: 'rater-sam', better: 'new', at: 2000 }] }) });
  render(createElement(SendBackDialog, { assignmentId: 1, onClose() {}, onFile() {} }));
  await screen.findByRole('button', { name: 'Maak bestand' });
  expect(screen.queryByRole('button', { name: 'Kopieer link' })).toBeNull();

  // Ook op een ander apparaat blijft het een teruggestuurd bestand en geen gedeelde opdracht
  const json = await fileOf(() => exportDataset(1, { settings: false }));
  await Promise.all(db.tables.map(t => t.clear()));
  const { result, compareId } = await openDataset(Object.assign(new File([json], 'terug.json'), { text: async () => json }));
  expect(compareId).toBeUndefined();
  expect(isReceived(result.assignmentId)).toBe(false);
});

it('onthoudt namen uit de nieuwe bestandsnamen om af te dekken, geen titels', () => {
  const stored = [1, 2, 3, 4, 5].map((id): Text => ({ id, assignmentId: 1, content: 'Eerste', originalFilename: `Kantine scan0${id}.docx`, anonymizedName: `Tekst ${id}`, createdAt }));
  const added = [{ text: stored[0], content: 'Groet, Noor Vink', originalFilename: 'Kantine Noor Vink herschreven.docx' }];
  expect(namesInNew(stored, added).sort()).toEqual(['noor', 'vink']);
});

it('stelt de goede leerling voor op inhoud of bestandsnaam, en bij twijfel niemand', () => {
  const text = (id: number, originalFilename: string, content = ''): Text => ({ id, assignmentId: 1, content, originalFilename, anonymizedName: `Tekst ${id}`, createdAt });
  const first = 'De school moet later beginnen omdat pubers in de ochtend nog slaperig zijn en minder onthouden.';
  const texts = [text(1, 'betoog Noor Vink.docx', first), text(2, 'betoog Sem Bakker.docx', 'Huiswerk kost te veel tijd en levert weinig op voor de meeste leerlingen in de klas.'), text(3, 'betoog Yara.jpg')];
  expect(suggestText('scan0012.docx', `${first} Daarom begint de eerste les voortaan om half tien.`, texts)).toBe(1);
  expect(suggestText('betoog Yara versie twee.jpg', '', texts)).toBe(3);
  expect(suggestText('betoog Sem Bakker.docx', '', texts)).toBe(2);
  expect(suggestText('betoog Sem Visser.docx', '', [...texts, text(4, 'betoog Sem Visser.docx')])).toBe(4);
  expect(suggestText('betoog.docx', 'Iets heel anders.', texts)).toBeUndefined();
});

it('meldt een gelijk bestand en een leerling die al een nieuwe versie heeft', async () => {
  File.prototype.text ??= function (this: File) { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsText(this); }); };
  render(inRouter(createElement(Routes, null, createElement(Route, { path: '/upload/:assignmentId', element: createElement(Upload) })), ['/upload/1?nieuw']).app);
  await screen.findByText('Nieuwe versies bij Verzonnen');
  const files = [['v4.txt', ' Eerste  4\n'], ['v1.txt', 'Nog een versie']].map(([name, text]) => new File([text], name, { type: 'text/plain' }));
  fireEvent.change(document.querySelector('#file-upload')!, { target: { files } });
  await screen.findByText('De tekst is gelijk aan de eerste versie. Kies het herschreven bestand.');
  await screen.findByText('Tekst 1 heeft al een nieuwe versie. Haal die eerst weg bij Oud en nieuw.');
});

it('zegt bij oud en nieuw niet dat er in één versie namen zijn afgedekt', () => {
  const text = { assignmentId: 1, content: 'Groet, Noor', originalFilename: '', anonymizedName: 'Versie A', createdAt };
  const { rerender } = render(createElement(TextCard, { text: { ...text, id: 1 }, names: new Set(['noor']) }));
  expect(screen.queryByText('Toon de namen')).not.toBeNull();
  rerender(createElement(TextCard, { text, names: new Set(['noor']) }));
  expect(screen.queryByText('Toon de namen')).toBeNull();
  expect(screen.queryByText('Groet, [naam]')).not.toBeNull();
});
