// @vitest-environment jsdom
// Foto's heten IMG_2031: de docent typt de naam, en een oudere back-up blijft daarna bij dezelfde teksten horen. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ManageStudentsDialog } from '@/components/ManageStudentsDialog';
import { calculateBradleyTerry } from '../bradley-terry';
import { db } from '../db';
import { exportTextsOnly, importDataset } from '../exportImport';
import { setReceived } from '../received';
import { hasName, isPhotoName, knownNames } from '../known-names';
import { classmateRemarks } from '../class-picture';

const createdAt = new Date(2026, 11, 1);
const PAGE = 'data:image/jpeg;base64,/9j/4AAQ';
/** Zoals een back-up van vóór het typen van de namen */
const backup = (fileName = (i: number) => `IMG_${2030 + i}.jpg`) => new File([JSON.stringify({
  assignment: { title: 'Handschrift', genre: 'Betoog', createdAt, updatedAt: createdAt },
  texts: [1, 2, 3].map(id => ({ id, assignmentId: 1, content: '', pages: [PAGE], originalFilename: fileName(id), anonymizedName: `Tekst ${id}`, createdAt: new Date(+createdAt + id) })),
  judgements: [[1, 2], [2, 3], [1, 3]].map(([textAId, textBId], i) => ({ id: i + 1, assignmentId: 1, textAId, textBId, winner: 'A', raterId: 'sam', createdAt: new Date(+createdAt + 100 + i) })),
})], 'back-up.json');
const grades = async () => calculateBradleyTerry(await db.texts.toArray(), await db.judgements.toArray(), 0.1).map(r => [r.textId, r.rank, r.grade]);
const fileNames = async () => (await db.texts.toArray()).map(t => t.originalFilename);

beforeEach(async () => { localStorage.clear(); await db.delete(); await db.open(); });
afterEach(cleanup);

it('ziet of er een naam in een bestandsnaam staat', () => {
  for (const name of ['IMG_2031.jpg', 'IMG_2038.jpg, IMG_2039.jpg', 'IMG-20261212-WA0003.jpg', 'PXL_20261212_101112.jpg', 'scan 3.pdf', 'Adobe Scan 12 dec 2026.pdf', 'WhatsApp Image 2026-12-12 at 10.11.12.jpeg', 'Nr 3.jpg', 'Pg 1.jpg', 'Scan april.pdf', 'Toets mei.pdf', 'havo 4 toetsweek 2.docx', '4H.docx', 'Pg 1a.jpg', 'mei 2026 4H.pdf']) expect(hasName(name), name).toBe(false);
  for (const name of ['Bo.jpg', 'Li.png', 'Jan B..jpg', 'April.jpg', 'Noor Vink.jpg', 'betoog_noor.pdf', "Sam O'Neil.png", 'IMG_2031 Yara.jpg', 'bo.docx', 'Li 4H.docx', 'li_4h.docx', 'Jan 4H.docx', 'Mei 4 havo.docx', 'V5b Bo.docx']) expect(hasName(name), name).toBe(true);
});

it('bewaart een getypte naam, ook bij sluiten met Escape, en een oude back-up geeft geen dubbele teksten of andere cijfers', async () => {
  const { assignmentId } = await importDataset(backup());
  const before = await grades();
  render(createElement(ManageStudentsDialog, { assignmentId, assignmentTitle: 'Handschrift', open: true, onOpenChange: () => {}, onUpdate: () => {}, onAddFiles: () => {} }));
  const field = await screen.findByLabelText('Naam bij Tekst 1');
  fireEvent.change(field, { target: { value: 'Nor Vink' } });
  fireEvent.blur(field);
  await waitFor(async () => expect((await fileNames())[0]).toBe('Nor Vink'));
  fireEvent.change(field, { target: { value: 'Noor Vink' } });
  fireEvent.change(screen.getByLabelText('Naam bij Tekst 2'), { target: { value: ' ' } }); // leeg: de oude blijft
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  await waitFor(async () => expect(await fileNames()).toEqual(['Noor Vink', 'IMG_2032.jpg', 'IMG_2033.jpg']));

  const again = await importDataset(backup());
  expect(again).toMatchObject({ assignmentId, newTexts: 0, newJudgements: 0 });
  expect(await fileNames()).toEqual(['Noor Vink', 'IMG_2032.jpg', 'IMG_2033.jpg']);
  expect(await grades()).toEqual(before);
});

it('neemt op een ander apparaat de getypte namen uit een nieuwere back-up over', async () => {
  await importDataset(backup());
  const before = await grades();
  expect(await importDataset(backup(i => ['', 'Noor Vink', 'Sam Bos', 'Yara Pol'][i]))).toMatchObject({ newTexts: 0, newJudgements: 0 });
  expect(await fileNames()).toEqual(['Noor Vink', 'Sam Bos', 'Yara Pol']);
  expect(await grades()).toEqual(before);
});

it('vervangt een naam die er al staat nooit door een getypte uit een bestand', async () => {
  await importDataset(backup(i => ['', 'Noor Vink.jpg', 'Sam Bos.jpg', 'IMG_2033.jpg'][i]));
  expect(await importDataset(backup(i => ['', 'Jan?', 'sterk begin', 'Yara Pol'][i]))).toMatchObject({ otherNames: ['Tekst 1', 'Tekst 2'] });
  expect(await fileNames()).toEqual(['Noor Vink.jpg', 'Sam Bos.jpg', 'Yara Pol']);
});

it('geeft in Leerlingbeheer geen naamveld bij een tekst van een collega, ook niet uit een ouder deelbestand met namen', async () => {
  const { assignmentId } = await importDataset(backup(i => ['', 'Noor Vink.jpg', '', 'IMG_2033.jpg'][i]));
  setReceived(assignmentId, { times: [+createdAt + 1] });
  render(createElement(ManageStudentsDialog, { assignmentId, assignmentTitle: 'Handschrift', open: true, onOpenChange: () => {}, onUpdate: () => {}, onAddFiles: () => {} }));
  const field = await screen.findByLabelText('Naam bij Tekst 3') as HTMLInputElement;
  expect(screen.queryByLabelText('Naam bij Tekst 1')).toBeNull();
  expect(screen.queryByLabelText('Naam bij Tekst 2')).toBeNull();
  fireEvent.change(field, { target: { value: '' } });
  fireEvent.blur(field);
  await waitFor(() => expect(field.value).toBe('IMG_2033'));
});

it('laat een verbeterde naam staan bij een oudere back-up, hoe kort die naam ook is, en zegt dat', async () => {
  const names = ['', 'Jan B.', 'Bo', 'April'];
  await importDataset(backup(i => names[i]));
  const before = await grades();
  expect(await importDataset(backup(() => 'Piet Pol'))).toMatchObject({ otherNames: ['Tekst 1', 'Tekst 2', 'Tekst 3'], newTexts: 0, newJudgements: 0 });
  expect(await fileNames()).toEqual(names.slice(1));
  expect(await grades()).toEqual(before);
  // Geen melding als er niets verschilt, of als in het bestand alleen nog de naam van de foto staat
  expect(await importDataset(backup(i => names[i]))).toMatchObject({ otherNames: [] });
  expect(await importDataset(backup())).toMatchObject({ otherNames: [] });
  expect(await fileNames()).toEqual(names.slice(1));
});

it('dekt een naam af die alleen in het geopende bestand staat, in een deelbestand en op het leerlingblad', async () => {
  const { assignmentId } = await importDataset(backup(i => ['', 'Noor Vink', 'Sam Bos', 'Piet Pol'][i]));
  const before = await grades();
  const fixed = JSON.parse(await backup(i => ['', 'Noor Vink', 'Sam Bos', 'Bo Smit'][i]).text());
  fixed.texts[0].remarks = [{ id: 'r1', raterId: 'kim', raterName: 'Kim', text: 'Beter dan Bo', at: +createdAt + 500 }];
  fixed.judgements[0].comment = 'Smit schrijft vlotter';
  fixed.judgements[0].createdAt = new Date(+createdAt + 900);
  fixed.judgements[0].raterId = 'kim';
  expect(await importDataset(new File([JSON.stringify(fixed)], 'b.json'))).toMatchObject({ otherNames: ['Tekst 3'], newRemarks: 1, newJudgements: 1 });
  expect((await db.assignments.get(assignmentId))!.names).toEqual(['bo', 'smit']);
  expect(await fileNames()).toEqual(['Noor Vink', 'Sam Bos', 'Piet Pol']);
  expect((await grades()).length).toBe(before.length);

  const texts = await db.texts.toArray();
  const names = knownNames(texts, (await db.assignments.get(assignmentId))!.names);
  const result = { ...texts[0], textId: texts[0].id! } as unknown as Parameters<typeof classmateRemarks>[0][number];
  expect(classmateRemarks([result], new Map([[texts[0].id!, [{ text: 'Beter dan Bo' }]]]), names)).toHaveLength(1);

  await db.texts.toCollection().modify(t => { delete t.pages; }); // de nagebootste opslag bewaart geen Blob
  let shared: Blob | undefined;
  URL.createObjectURL = (b) => { shared = b as Blob; return 'blob:x'; };
  URL.revokeObjectURL = () => {};
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await exportTextsOnly(assignmentId);
  click.mockRestore();
  const file = await new Promise<string>(r => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsText(shared!); });
  expect(file).toContain('Beter dan [naam]');
  expect(file).not.toMatch(/\b(Bo|Smit|Piet|Pol)\b/i);
});

it('telt alleen een echt andere naam als verschil, en IMG_2031 niet als getypte naam', async () => {
  await importDataset(backup(i => ['', 'Zoë Vink', 'IMG_2032', 'Leerling 12'][i]));
  expect(await importDataset(backup(i => ['', ' zoe\u0308  vink', 'IMG_2032.jpg', 'Leerling 12'][i]))).toMatchObject({ otherNames: [] });
  expect(await importDataset(backup(i => ['', 'Zoë Vink', 'Bo', 'IMG_2033'][i]))).toMatchObject({ otherNames: [] });
  expect(await fileNames()).toEqual(['Zoë Vink', 'Bo', 'Leerling 12']);
  for (const name of ['IMG_2031', 'DSC01234', 'Scan blad 5, Scan blad 6', 'Scan 12 dec', 'IMG_E2031', '20261201_101112']) expect(isPhotoName(name), name).toBe(true);
  for (const name of ['Bo', 'Jan 2', 'Leerling 12', '12', 'Scan Bo 3', 'April']) expect(isPhotoName(name), name).toBe(false);
});

it('bewaart een andere naam uit het bestand ook als nog niemand hem noemt, maar geen gewoon woord', async () => {
  const withText = async (names: string[], own?: unknown) => {
    const data = JSON.parse(await backup(i => names[i - 1]).text());
    for (const t of data.texts) { delete t.pages; t.content = 'In de winter is het koud. groetjes bo'; }
    data.assignment.names = own;
    return new File([JSON.stringify(data)], 'b.json');
  };
  const { assignmentId } = await importDataset(await withText(['Noor Vink', 'Sam Bos', 'Piet Pol']));
  const names = async () => (await db.assignments.get(assignmentId))!.names;
  await importDataset(await withText(['Noor Vink', 'Sam Bos', 'Yara de Winter'], ['li', 3, null]));
  expect(await names()).toEqual(['li', 'yara']);
  await importDataset(await withText(['Piet Pol', 'Piet Pol', 'Piet Pol'], {}));
  expect(await names()).toEqual(['li', 'yara']); // Piet Pol is hier al bekend
});

it('dekt na "geen naam" of "onbekend" die gewone woorden niet af', async () => {
  const { assignmentId } = await importDataset(backup(i => ['', 'Noor Vink', 'Sam Bos', 'Yara Pol'][i]));
  await importDataset(backup(i => ['', 'geen naam', 'onbekend', 'Bo'][i]));
  const { names } = (await db.assignments.get(assignmentId))!;
  expect(names).toEqual(['bo']);
  expect([...knownNames(await db.texts.toArray(), ['geen', ...names!])].sort()).toEqual(['bo', 'bos', 'noor', 'pol', 'sam', 'vink', 'yara']);
});

it('laat een naam uit een bestandsnaam verbeteren, dekt de oude naam dan af en de woorden uit de titel niet', async () => {
  const files = ['', 'Betoog havo zeeslag Noor def.docx', 'Betoog havo zeeslag Sam.docx', 'Betoog havo zeeslag Yara p1.jpg, Betoog havo zeeslag Yara p2.jpg'];
  const data = JSON.parse(await backup(i => files[i]).text());
  for (const t of data.texts) t.content = 'De Zeeslag was op de Havo. Dit Betoog is van Noor en Sam.';
  const old = () => new File([JSON.stringify(data)], 'oud.json');
  const { assignmentId } = await importDataset(old());
  const before = await grades();
  const dialog = (open: boolean) => createElement(ManageStudentsDialog, { assignmentId, assignmentTitle: 'Handschrift', open, onOpenChange: () => {}, onUpdate: () => {}, onAddFiles: () => {} });
  const view = render(dialog(true));
  const typed = ['N. Vink', 'S. Bos', 'Y. Pol'];
  for (const [i, value] of typed.entries()) {
    const field = await screen.findByLabelText(`Naam bij Tekst ${i + 1}`);
    fireEvent.change(field, { target: { value } });
    if (i < 2) fireEvent.blur(field);
    else { fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); view.rerender(dialog(false)); } // sluiten terwijl de laatste naam nog niet bewaard is
    await waitFor(async () => expect((await fileNames())[i]).toBe(value));
  }
  const names = async () => (await db.assignments.get(assignmentId))!.names;
  expect(await names()).toEqual(['noor', 'sam', 'yara']); // yara staat nog nergens, maar kan later in een opmerking komen
  expect(await importDataset(old())).toMatchObject({ assignmentId, newTexts: 0, newJudgements: 0 });
  expect(await fileNames()).toEqual(typed);
  expect(await names()).toEqual(['noor', 'sam', 'yara']);
  expect(await grades()).toEqual(before);
});

it('herkent de titel ook als de docent al bij de meeste teksten een naam typte', () => {
  const texts = [...Array.from({ length: 9 }, (_, i) => `Leerling ${i}`), ...['Noor', 'Sam', 'Yara'].map(n => `Zeeslag ${n}.docx`)]
    .map((originalFilename, i) => ({ content: '', originalFilename, anonymizedName: `Tekst ${i + 1}` }));
  expect([...knownNames(texts)].sort()).toEqual(['noor', 'sam', 'yara']);
});
