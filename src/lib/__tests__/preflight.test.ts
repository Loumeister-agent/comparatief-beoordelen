import { describe, it, expect } from 'vitest';
import { checkTexts, isBlocking } from '@/lib/preflight';

const words = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i}`).join(' ');
const item = (name: string, text: string | null, html?: string) => ({ name, parsed: text === null ? null : { text, html } });

describe('checkTexts', () => {
  it('meldt niets bij gewone teksten', () => {
    expect(checkTexts([item('a.docx', words('a', 100)), item('b.docx', words('b', 90))])).toEqual([]);
  });

  it('houdt onleesbare, lege en niet-tekstbestanden tegen', () => {
    const issues = checkTexts([item('a.docx', null), item('b.txt', ' \n '), item('c.txt', 'P\0K\0')]);
    expect(issues.map(i => [i.index, i.kind])).toEqual([[0, 'unreadable'], [1, 'empty'], [2, 'unreadable']]);
    expect(issues.every(isBlocking)).toBe(true);
  });

  it('laat een Word-bestand met alleen een afbeelding door', () => {
    const scan = '<p><img src="data:image/png;base64,x"></p>';
    expect(checkTexts([item('a.docx', '', scan), item('b.docx', '', scan)])).toEqual([]);
  });

  it('herkent een dubbele tekst ook als er een plaatje in staat', () => {
    const text = words('a', 100);
    expect(checkTexts([item('a', text), item('b', text, '<p><img src="x"></p>')]))
      .toEqual([{ index: 1, kind: 'duplicate', other: 0 }]);
  });

  it('waarschuwt voor een opvallend korte tekst, zonder te blokkeren', () => {
    const issues = checkTexts([item('a', words('a', 90)), item('b', words('b', 120)), item('c', words('c', 20))]);
    expect(issues).toEqual([{ index: 2, kind: 'short', words: 20, typicalWords: 90 }]);
    expect(issues.some(isBlocking)).toBe(false);
  });

  it('herkent gelijke en bijna gelijke teksten', () => {
    const base = words('a', 100);
    const issues = checkTexts([
      item('a', base),
      item('b', base.toUpperCase().replace(/ /g, ',\n')),
      item('c', base.replace('a50', 'anders')),
      item('d', words('d', 100)),
    ]);
    expect(issues).toEqual([
      { index: 1, kind: 'duplicate', other: 0 },
      { index: 2, kind: 'duplicate', other: 0 },
    ]);
  });

  it('ziet twee keer dezelfde naam, ook met een andere extensie of hoofdletter', () => {
    expect(checkTexts([item('Sam.docx', words('a', 50)), item('sam.txt', words('b', 50))]))
      .toEqual([{ index: 1, kind: 'name', other: 0 }]);
  });
});

describe('tekencodering', () => {
  it('waarschuwt voor vreemde tekens zonder te blokkeren, en houdt een pdf tegen', async () => {
    const latin1 = new TextDecoder().decode(new Uint8Array([0xc9, 0xe9, 0x6e, 0x20, 0x63, 0x61, 0x66, 0xe9]));
    const issues = checkTexts([item('a.txt', latin1), item('b.txt', '%PDF-1.7 rommel')]);
    expect(issues.map(i => [i.index, i.kind])).toEqual([[0, 'garbled'], [1, 'unreadable']]);
    expect(isBlocking(issues[0])).toBe(false);
  });
});
