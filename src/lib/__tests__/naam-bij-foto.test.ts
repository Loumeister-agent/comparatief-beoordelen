// @vitest-environment jsdom
// Foto's heten IMG_2031: de docent typt de naam, en een oudere back-up blijft daarna bij dezelfde teksten horen. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ManageStudentsDialog } from '@/components/ManageStudentsDialog';
import { calculateBradleyTerry } from '../bradley-terry';
import { db } from '../db';
import { exportDataset, exportTextsOnly, importDataset } from '../exportImport';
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
  expect((await db.texts.toArray()).map(t => t.earlierNames)).toEqual([undefined, undefined, ['Bo Smit']]);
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
  const names = async () => [...await known(assignmentId)].sort();
  await importDataset(await withText(['Noor Vink', 'Sam Bos', 'Yara de Winter'], ['li', 3, null]));
  expect(await names()).toEqual(['bos', 'li', 'noor', 'piet', 'pol', 'sam', 'vink', 'yara']);
  await importDataset(await withText(['Piet Pol', 'Sam Bos', 'Piet Pol'], {}));
  expect(await names()).toEqual(['bos', 'li', 'noor', 'piet', 'pol', 'sam', 'vink', 'yara']); // Piet Pol is hier al bekend
});

it('dekt na "geen naam" of "onbekend" die gewone woorden niet af', async () => {
  const { assignmentId } = await importDataset(backup(i => ['', 'Noor Vink', 'Sam Bos', 'Yara Pol'][i]));
  await importDataset(backup(i => ['', 'geen naam', 'onbekend', 'Bo'][i]));
  expect([...await known(assignmentId)].sort()).toEqual(['bo', 'bos', 'noor', 'pol', 'sam', 'vink', 'yara']);
  expect(knownNames([], ['geen', 'bo'])).toEqual(new Set(['bo'])); // eerder bewaard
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
  const names = async () => [...knownNames(await db.texts.toArray(), (await db.assignments.get(assignmentId))!.names)].sort();
  expect(await names()).toEqual(['bos', 'noor', 'pol', 'sam', 'vink', 'yara']); // yara staat nog nergens, maar kan later in een opmerking komen
  expect(await importDataset(old())).toMatchObject({ assignmentId, newTexts: 0, newJudgements: 0 });
  expect(await fileNames()).toEqual(typed);
  expect(await names()).toEqual(['bos', 'noor', 'pol', 'sam', 'vink', 'yara']);
  expect(await grades()).toEqual(before);
});

it('herkent de titel ook als de docent al bij de meeste teksten een naam typte', () => {
  const texts = [...Array.from({ length: 9 }, (_, i) => `Leerling ${i}`), ...['Noor', 'Sam', 'Yara'].map(n => `Zeeslag ${n}.docx`)]
    .map((originalFilename, i) => ({ content: '', originalFilename, anonymizedName: `Tekst ${i + 1}` }));
  expect([...knownNames(texts)].sort()).toEqual(['noor', 'sam', 'yara']);
});

/** Typt een naam in Leerlingbeheer en sluit het venster */
const rename = async (assignmentId: number, n: number, name: string) => {
  const dialog = (open: boolean) => createElement(ManageStudentsDialog, { assignmentId, assignmentTitle: 'Handschrift', open, onOpenChange: () => {}, onUpdate: () => {}, onAddFiles: () => {} });
  const view = render(dialog(true));
  const field = await screen.findByLabelText(`Naam bij Tekst ${n}`);
  fireEvent.change(field, { target: { value: name } });
  fireEvent.blur(field);
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  view.rerender(dialog(false));
  await waitFor(async () => expect((await fileNames())[n - 1]).toBe(name));
  cleanup();
};
const known = async (assignmentId: number) => knownNames(await db.texts.where('assignmentId').equals(assignmentId).toArray(), (await db.assignments.get(assignmentId))!.names);
const named = (...names: string[]) => backup(i => names[i - 1]);
const fileOf = async (make: () => Promise<unknown>) => {
  await db.texts.toCollection().modify(t => { delete t.pages; }); // de nagebootste opslag bewaart geen Blob
  let blob: Blob | undefined;
  URL.createObjectURL = (b) => { blob = b as Blob; return 'blob:x'; };
  URL.revokeObjectURL = () => {};
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  await make();
  click.mockRestore();
  return new Promise<string>(r => { const f = new FileReader(); f.onload = () => r(f.result as string); f.readAsText(blob!); });
};

it('houdt een titelwoord uit de namen, ook als het venster na elke naam dichtgaat en er een nakomer is', async () => {
  const { assignmentId } = await importDataset(named('Betoog Zeeslag Noor.docx', 'Betoog Zeeslag Sam.docx', 'Betoog Zeeslag Yara.docx'));
  await rename(assignmentId, 1, 'N. Vink');
  await rename(assignmentId, 2, 'S. Bos');
  await db.texts.add({ assignmentId, content: 'De Zeeslag', originalFilename: 'Betoog Zeeslag Bo.docx', anonymizedName: 'Tekst 4', createdAt: new Date() });
  for (const [n, name] of [[3, 'Y. Pol'], [4, 'B. Smit']] as const) {
    await rename(assignmentId, n, name);
    expect([...await known(assignmentId)]).not.toContain('zeeslag');
  }
  expect([...await known(assignmentId)]).toEqual(expect.arrayContaining(['noor', 'sam', 'yara', 'bo']));
});

it('dekt een naam af na wijzigen in twee stappen en na het verdwijnen van een naamgenoot, ook in een deelbestand', async () => {
  const { assignmentId } = await importDataset(named('Betoog Noor def.docx', 'Noor Blom.docx', 'Sam Bos.docx'));
  const before = await grades();
  await rename(assignmentId, 1, 'Noor Vink');
  await rename(assignmentId, 1, 'N. Vink');
  await rename(assignmentId, 2, 'N. Blom');
  expect([...await known(assignmentId)]).toContain('noor');
  expect(await grades()).toEqual(before);

  // Een opmerking van later; en een naam die gelijk is aan "Tekst 2" gaat als enige bestandsnaam mee
  await db.texts.update(3, { remarks: [{ id: 'r', raterId: 'sam', text: 'Beter dan Noor', at: 1 }] });
  await rename(assignmentId, 2, 'Tekst 2');
  const shared = await fileOf(() => exportTextsOnly(assignmentId));
  expect(shared).toContain('Beter dan [naam]');
  expect(shared).not.toMatch(/Noor|Blom|earlierNames/);
  setReceived(assignmentId, { times: [1, 2, 3].map(i => +createdAt + i) });
  expect(await fileOf(() => exportDataset(assignmentId, { settings: false }))).not.toContain('earlierNames');
});

it('neemt eerdere namen mee in een back-up, leest ze streng en krijgt ze terug uit een oude back-up', async () => {
  const old = () => named('Betoog Zeeslag Noor.docx', 'Betoog Zeeslag Sam.docx', 'Betoog Zeeslag Yara.docx');
  // Namen vervangen door de versie die de oude niet bewaarde
  const { assignmentId } = await importDataset(named('N. Vink', 'S. Bos', 'Y. Pol'));
  const before = await grades();
  for (let i = 0; i < 2; i++) expect(await importDataset(old())).toMatchObject({ assignmentId, newTexts: 0, newJudgements: 0 });
  expect(await fileNames()).toEqual(['N. Vink', 'S. Bos', 'Y. Pol']);
  expect((await db.texts.get(1))!.earlierNames).toEqual(['Betoog Zeeslag Noor.docx']);
  expect([...await known(assignmentId)].sort()).toEqual(['bos', 'noor', 'pol', 'sam', 'vink', 'yara']);
  expect(await grades()).toEqual(before);

  const copy = JSON.parse(await fileOf(() => exportDataset(assignmentId)));
  await db.delete(); await db.open();
  copy.texts[1].earlierNames = 'Sam';
  copy.texts[2].earlierNames = [3, null, 'IMG_2031.jpg', 'Yara'];
  await importDataset(new File([JSON.stringify(copy)], 'nieuw.json'));
  expect((await db.texts.toArray()).map(t => t.earlierNames)).toEqual([['Betoog Zeeslag Noor.docx'], ['Sam'], ['Yara']]);
  expect(await grades()).toEqual(before);
});

it('dekt beide namen nog af als de docent ze verwisselt, en herkent bij twee teksten de titel nog', async () => {
  const data = JSON.parse(await named('Betoog Zeeslag Noor.txt', 'Betoog Zeeslag Sam.txt').text());
  data.texts = data.texts.slice(0, 2).map((t: object) => ({ ...t, pages: undefined, content: 'De Zeeslag. Groeten van Noor en Sam.' }));
  data.judgements = data.judgements.slice(0, 1);
  const { assignmentId } = await importDataset(new File([JSON.stringify(data)], 'b.json'));
  await rename(assignmentId, 1, 'Sam');
  await rename(assignmentId, 2, 'Noor');
  expect([...await known(assignmentId)].sort()).toEqual(['noor', 'sam']);
  expect(JSON.parse(await fileOf(() => exportTextsOnly(assignmentId))).assignment.names).toEqual(['noor', 'sam']);
});
