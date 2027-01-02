// @vitest-environment jsdom
import { createElement } from 'react';
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { TextBody } from '@/components/compare/TextCard';

it('houdt opmaak maar laat geen scripts uit een document door', () => {
  const contentHtml = '<p><strong>Vet</strong> <a href="javascript:alert(1)">bron</a><img src="x" onerror="alert(1)"></p>';
  const { container } = render(createElement(TextBody, { text: { content: '', contentHtml } }));
  expect(container.querySelector('strong')!.textContent).toBe('Vet');
  expect(container.innerHTML).not.toMatch(/javascript:|onerror/);
});

it('laadt niets van buiten en houdt plaatjes en opmaak uit Word', () => {
  const x = 'https://voorbeeld.invalid/x';
  const word = '<h1>Kop</h1><ul><li>punt</li></ul><table><tbody><tr><td colspan="2">cel</td></tr></tbody></table><p><img src="data:image/png;base64,AAAA" alt="tekening"><img src="data:null;base64,AAAA"> <a href="https://voorbeeld.invalid/bron">bron</a></p>';
  const outside = `<img src="${x}"><img src=" HTTPS://voorbeeld.invalid/x"><img src="//voorbeeld.invalid/x"><img srcset="${x} 2x"><picture><source srcset="${x}"></picture>`
    + `<video src="${x}" poster="${x}"></video><audio src="${x}"></audio><p style="background:url(${x})">stijl</p><style>p{background:url(${x})}</style>`
    + `<table background="${x}"></table><svg><image href="${x}"/><use href="${x}"/></svg><input type="image" src="${x}"><iframe src="${x}"></iframe><link rel="stylesheet" href="${x}">`
    + `<form action="${x}"><button>verstuur</button></form>`;
  const { container } = render(createElement(TextBody, { text: { content: '', contentHtml: word + outside } }));
  expect(container.firstElementChild!.innerHTML.startsWith(word)).toBe(true);
  expect(container.innerHTML.replace(word, '')).not.toMatch(/voorbeeld\.invalid|<form|<style/i);
});

it('laat van invoervelden alleen de aankruisvakjes uit Word staan', () => {
  const contentHtml = '<p><input type="checkbox" checked="checked"> gedaan <input type="CHECKBOX"> niet</p><p><input type="password"><input type="text"><input><input type="file"><input type="submit"><input type="radio"></p>';
  const { container } = render(createElement(TextBody, { text: { content: '', contentHtml } }));
  expect([...container.querySelectorAll('input')].map(i => [i.type, i.checked])).toEqual([['checkbox', true], ['checkbox', false]]);
});

it('laat een voetnoot naar de noot in dezelfde tekst gaan, ook als een andere tekst op het scherm dezelfde nummers heeft', () => {
  const contentHtml = '<p>Zin<sup><a href="#footnote-2" id="footnote-ref-2">[1]</a></sup> <a href="https://voorbeeld.invalid/#deel">bron</a></p><ol><li id="footnote-2">Noot <a href="#footnote-ref-2">↑</a></li></ol>';
  const text = { content: '', contentHtml };
  const { container } = render(createElement('div', null, createElement(TextBody, { text }), createElement(TextBody, { text })));
  const sheets = [...container.querySelectorAll('.docx-content')];
  expect(sheets).toHaveLength(2);
  for (const sheet of sheets) {
    const [note, source, back] = [...sheet.querySelectorAll('a')].map(a => a.getAttribute('href')!);
    expect(document.getElementById(note.slice(1))).toBe(sheet.querySelector('li'));
    expect(document.getElementById(back.slice(1))).toBe(sheet.querySelector('sup a'));
    expect(source).toBe('https://voorbeeld.invalid/#deel');
  }
});
