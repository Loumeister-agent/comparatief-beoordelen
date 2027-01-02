// @vitest-environment jsdom
// Foto's heten IMG_2031: de docent typt de naam, en een oudere back-up blijft daarna bij dezelfde teksten horen. Alles is verzonnen.
import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ManageStudentsDialog } from '@/components/ManageStudentsDialog';
import { calculateBradleyTerry } from '../bradley-terry';
import { db } from '../db';
import { importDataset } from '../exportImport';
import { hasName } from '../known-names';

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
  for (const name of ['IMG_2031.jpg', 'IMG_2038.jpg, IMG_2039.jpg', 'IMG-20261212-WA0003.jpg', 'PXL_20261212_101112.jpg', 'scan 3.pdf', 'Adobe Scan 12 dec 2026.pdf', 'WhatsApp Image 2026-12-12 at 10.11.12.jpeg', 'Nr 3.jpg', 'Pg 1.jpg', 'Scan april.pdf', 'Toets mei.pdf']) expect(hasName(name), name).toBe(false);
  for (const name of ['Bo.jpg', 'Li.png', 'Jan B..jpg', 'April.jpg', 'Noor Vink.jpg', 'betoog_noor.pdf', "Sam O'Neil.png", 'IMG_2031 Yara.jpg']) expect(hasName(name), name).toBe(true);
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
  expect(await importDataset(backup(i => ['', 'Jan?', 'sterk begin', 'Yara Pol'][i]))).toMatchObject({ otherNames: 2 });
  expect(await fileNames()).toEqual(['Noor Vink.jpg', 'Sam Bos.jpg', 'Yara Pol']);
});

it('geeft in Leerlingbeheer geen naamveld bij een echte naam of bij een tekst van een collega', async () => {
  const { assignmentId } = await importDataset(backup(i => ['', 'Noor Vink.jpg', '', 'IMG_2033.jpg'][i]));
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
  expect(await importDataset(backup(() => 'Piet Pol'))).toMatchObject({ otherNames: 3, newTexts: 0, newJudgements: 0 });
  expect(await fileNames()).toEqual(names.slice(1));
  expect(await grades()).toEqual(before);
  // Geen melding als er niets verschilt, of als in het bestand alleen nog de naam van de foto staat
  expect(await importDataset(backup(i => names[i]))).toMatchObject({ otherNames: 0 });
  expect(await importDataset(backup())).toMatchObject({ otherNames: 0 });
  expect(await fileNames()).toEqual(names.slice(1));
});
