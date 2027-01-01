// Leeg pdf-document voor de downloads. De standaardletters van jsPDF kennen alleen West-Europese tekens: ş en ł raken dan verminkt.
import type { jsPDF } from 'jspdf';
import regular from 'pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf?url';
import bold from 'pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf?url';

export const PDF_FONT = 'Liberation Sans';

/** Lettertypes laden; die komen uit de app zelf */
async function loadFont(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Lettertype niet geladen (${response.status})`);
  return new Uint8Array(await response.arrayBuffer()).reduce((all, byte) => all + String.fromCharCode(byte), '');
}

export async function newPdf(): Promise<jsPDF> {
  const { default: PDF } = await import('jspdf'); // groot: pas laden bij het downloaden
  const doc: jsPDF = new PDF();
  for (const [style, file] of Object.entries({ normal: await loadFont(regular), bold: await loadFont(bold) })) {
    doc.addFileToVFS(`${style}.ttf`, file);
    doc.addFont(`${style}.ttf`, PDF_FONT, style);
  }
  doc.setFont(PDF_FONT, 'normal');

  // Hebreeuws staat wel in het lettertype, maar jsPDF zet het achterstevoren
  const inFont = (line: string) => [...line].every((char) => {
    const code = char.codePointAt(0)!;
    return code <= 0xffff && !(code >= 0x590 && code <= 0x8ff) && doc.getFont().metadata.characterToGlyph(code) > 0;
  });

  // Een regel met een emoji of een ander schrift tekent de browser, want die kent die tekens wel.
  // shortcut: zo'n regel is een plaatje, dus niet te doorzoeken; een ander lettertype erbij als dat nodig blijkt
  const drawn = (line: string, x: number, y: number) => {
    const size = doc.getFontSize();
    const sharp = 4; // pixels per punt
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;
    const font = `${doc.getFont().fontStyle} ${size * sharp}px "${PDF_FONT}", Arial, sans-serif`;
    context.font = font;
    canvas.width = Math.ceil(context.measureText(line).width) + sharp;
    canvas.height = Math.ceil(size * sharp * 1.6);
    context.font = font; // een andere maat wist de instellingen
    context.fillStyle = doc.getTextColor();
    context.fillText(line, 0, size * sharp * 1.2);
    // Brede tekens zoals Chinees zijn bij het afbreken te smal gemeten: krimp tot het op de bladzijde past
    const fit = Math.min(1, (doc.internal.pageSize.getWidth() - 14 - x) / (canvas.width / sharp / doc.internal.scaleFactor));
    const toUnit = (pixels: number) => (pixels / sharp / doc.internal.scaleFactor) * fit;
    doc.addImage(canvas.toDataURL('image/png'), 'PNG', x, y - toUnit(size * sharp * 1.2), toUnit(canvas.width), toUnit(canvas.height));
  };

  const write = doc.text.bind(doc) as (line: string, x: number, y: number, ...rest: unknown[]) => jsPDF;
  doc.text = ((text: string | string[], x: number, y: number, ...rest: unknown[]) => {
    const step = (doc.getFontSize() * doc.getLineHeightFactor()) / doc.internal.scaleFactor;
    [text].flat().map((line) => line.normalize('NFC')).forEach((line, i) => {
      if (inFont(line)) write(line, x, y + i * step, ...rest);
      else drawn(line, x, y + i * step);
    });
    return doc;
  }) as typeof doc.text;
  return doc;
}
