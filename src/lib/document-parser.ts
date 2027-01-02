import { readPhoto } from './photos';

/**
 * Parse result containing both plain text and (optional) HTML, or the pages of a handwritten text
 */
export interface ParseResult {
  text: string;
  html?: string;
  pages?: Blob[];
}

/**
 * Parse DOCX or TXT file to plain text + HTML (for .docx formatting), and JPG, PNG or PDF to page images.
 * Mammoth is loaded dynamically to keep the main bundle CSP-clean
 * (bluebird/underscore inside mammoth use new Function()).
 */
export async function parseDocument(file: File, onPage?: (page: number, total: number) => void): Promise<ParseResult> {
  const extension = file.name.split('.').pop()?.toLowerCase();

  if (extension === 'txt') {
    return { text: await file.text() };
  }

  if (extension === 'docx' || extension === 'doc') {
    const mammoth = (await import('mammoth')).default;
    const arrayBuffer = await file.arrayBuffer();
    const [textResult, htmlResult] = await Promise.all([
      mammoth.extractRawText({ arrayBuffer }),
      mammoth.convertToHtml({ arrayBuffer }),
    ]);
    return {
      text: textResult.value,
      html: htmlResult.value,
    };
  }

  if (extension === 'pdf') {
    return { text: '', pages: await (await import('./pdf')).readPdf(file, onPage) };
  }

  if (extension === 'jpg' || extension === 'jpeg' || extension === 'png') {
    return { text: '', pages: [await readPhoto(file)] };
  }

  throw new Error(`Onondersteund bestandstype: ${extension}`);
}

/**
 * Generate anonymized name (Tekst 1, Tekst 2, etc.)
 */
export function generateAnonymizedName(index: number): string {
  return `Tekst ${index + 1}`;
}

/** 3 voor "Tekst 3", 0 voor een naam */
export const textNumber = (name: string) => Number(/^Tekst (\d+)$/.exec(name)?.[1] ?? 0);

/** Eén naam per regel, zodat voor- en achternaam bij elkaar blijven. */
export function parseNames(input: string): string[] {
  return input.split('\n').map(n => n.trim().replace(/\s+/g, ' ')).filter(Boolean);
}
