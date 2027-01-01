import { NEAR_DUPLICATE_OVERLAP, SCAN_MAX_WORDS, SHORT_TEXT_RATIO } from './constants';
import type { ParseResult } from './document-parser';
import { FILE_EXTENSIONS } from './utils';

/** Controle van de gekozen teksten, vóór het vergelijken begint. */
export interface PreflightIssue {
  index: number;
  kind: 'unreadable' | 'empty' | 'garbled' | 'short' | 'duplicate' | 'name' | 'unchanged';
  /** Voor 'duplicate' en 'name': de eerdere tekst waar deze op lijkt */
  other?: number;
  words?: number;
  typicalWords?: number;
}

/** Deze teksten kun je niet vergelijken; de rest is alleen een waarschuwing. */
export const isBlocking = (issue: PreflightIssue) => issue.kind === 'unreadable' || issue.kind === 'empty';

export const toWords = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

export const shingles = (words: string[]) =>
  new Set(words.slice(4).map((_, i) => words.slice(i, i + 5).join(' ')));

export function overlap(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  a.forEach(s => { if (b.has(s)) shared++; });
  return shared / (a.size + b.size - shared || 1);
}

export const nameKey = (name: string) => name.replace(FILE_EXTENSIONS, '').trim().toLowerCase();

/** `parsed: null` betekent dat het bestand niet te lezen was. */
export function checkTexts(items: { name: string; parsed: ParseResult | null }[]): PreflightIssue[] {
  const texts = items.map(({ name, parsed }) => {
    // Een nul-teken of pdf-kop wijst op een bestand dat geen gewone tekst is
    const readable = parsed !== null && !parsed.text.includes('\0') && !parsed.text.startsWith('%PDF-');
    // U+FFFD staat waar de tekencodering niet klopte
    const garbled = readable && parsed.text.includes('\uFFFD');
    const words = readable ? toWords(parsed.text) : [];
    // Een foto of scan met hooguit een naam erboven is wel te vergelijken, maar niet op woorden te controleren
    const scan = readable && (!!parsed.pages?.length || (!!parsed.html?.includes('<img') && words.length < SCAN_MAX_WORDS));
    return { name: nameKey(name), readable, garbled, scan, words, joined: words.join(' '), shingles: shingles(words) };
  });

  const counts = texts.map(t => t.words.length).filter(n => n > 0).sort((a, b) => a - b);
  const mid = Math.floor(counts.length / 2);
  const median = counts.length % 2 ? counts[mid] : (counts[mid - 1] + counts[mid]) / 2;

  const issues: PreflightIssue[] = [];
  texts.forEach((t, index) => {
    if (!t.readable) issues.push({ index, kind: 'unreadable' });
    else if (!t.words.length && !t.scan) issues.push({ index, kind: 'empty' });
    else if (!t.scan && counts.length >= 3 && t.words.length < median * SHORT_TEXT_RATIO) {
      issues.push({ index, kind: 'short', words: t.words.length, typicalWords: Math.round(median) });
    }

    if (t.garbled) issues.push({ index, kind: 'garbled' });

    const earlier = texts.slice(0, index);
    const duplicate = t.joined && !t.scan
      ? earlier.findIndex(o => !o.scan && (o.joined === t.joined || overlap(o.shingles, t.shingles) >= NEAR_DUPLICATE_OVERLAP))
      : -1;
    if (duplicate >= 0) issues.push({ index, kind: 'duplicate', other: duplicate });

    const sameName = earlier.findIndex(o => o.name === t.name);
    if (sameName >= 0) issues.push({ index, kind: 'name', other: sameName });
  });
  return issues;
}
