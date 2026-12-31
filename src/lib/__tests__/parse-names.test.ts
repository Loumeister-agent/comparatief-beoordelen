import { describe, expect, it } from 'vitest';
import { parseNames } from '@/lib/document-parser';

describe('parseNames', () => {
  it('houdt voor- en achternaam bij elkaar en slaat lege regels over', () => {
    expect(parseNames('Sam Voorbeeld\r\n\n  Vries, Robin de \nNoor\tVerzonnen\n')).toEqual([
      'Sam Voorbeeld', 'Vries, Robin de', 'Noor Verzonnen',
    ]);
  });
});
