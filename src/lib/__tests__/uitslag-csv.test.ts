// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { importCSV } from '../exportImport';

const open = (csv: string) => importCSV(new File([csv], 'x_resultaten.csv'));

it('stuurt bij de eigen uitslag-CSV naar de back-up, ook na opslaan met puntkomma\'s', async () => {
  for (const csv of ['Tekst,Bestandsnaam,Groep,Twijfel,Aantal beoordelingen,Opmerkingen\nTekst 1,a,b,,2,', '\uFEFFTekst;Rang;Cijfer;Aantal beoordelingen;Opmerkingen\nTekst 1;1;7;2;']) {
    await expect(open(csv)).rejects.toThrow('Open de back-up van de opdracht.');
  }
  await expect(open('a,b\n1,2')).rejects.toThrow('CSV moet de volgende kolommen bevatten');
});
