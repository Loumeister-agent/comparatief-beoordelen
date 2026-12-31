// @vitest-environment jsdom
// Alle namen zijn verzonnen.
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { TextCard } from '@/components/compare/TextCard';
import { coverNames, coverNamesInHtml, knownNames } from '../known-names';

afterEach(cleanup);

const file = (originalFilename: string, anonymizedName = 'Tekst 1', content = '') => ({ content, originalFilename, anonymizedName });

it('haalt namen uit bestandsnamen en de namenlijst, zonder de titel van de opdracht', () => {
  const names = knownNames([file('Betoog energie Sam van Voorbeeld 3V.docx'), file('betoog_energie_ZoëVerzonnen.docx'), file('Betoog energie Kim-Lee.txt'), file('Bo', 'Bo')]);
  for (const n of ['sam', 'voorbeeld', 'zoe', 'verzonnen', 'kim', 'lee', 'bo']) expect(names).toContain(n);
  for (const n of ['betoog', 'energie', 'van', 'tekst', 'docx']) expect(names).not.toContain(n);
});

it('laat gewone woorden uit een titel staan en houdt een voornaam die twee keer voorkomt', () => {
  const names = knownNames([file('Waarom vuurwerk - Sam Bedacht.docx', 'Tekst 1', 'ik ben sam en vraag waarom'), file('Sam Nep.docx', 'Tekst 2', 'en waarom dan'), file('Kim.docx')]);
  expect(names).not.toContain('waarom');
  expect(names).toContain('sam');
});

it('dekt alleen hele woorden met een hoofdletter af', () => {
  const names = new Set(['sam', 'voorbeeld', 'zoe', 'over', 'kim', 'lee']);
  expect(coverNames('Sam Voorbeeld en Zoë, Sams fiets, samen, Samen, een voorbeeld over Kim-Lee.', names))
    .toBe('[naam] en [naam], [naam] fiets, samen, Samen, een voorbeeld over [naam].');
});

it('raakt de opmaak van een Word-tekst niet aan', () => {
  const names = new Set(['sam']);
  expect(coverNamesInHtml('<p><a href="https://Sam.nl">Sam</a> &lt;b&gt;</p>', names)).toBe('<p><a href="https://Sam.nl">[naam]</a> &lt;b&gt;</p>');
  expect(coverNamesInHtml('<p>Kim<br/></p>', names)).toBe('<p>Kim<br/></p>');
});

it('laat op het blad de namen terugzien zonder de tekst te wijzigen', () => {
  const text = { id: 1, assignmentId: 1, ...file('Sam.docx', 'Tekst 1', 'Ik ben Sam.'), createdAt: new Date(2025, 0, 1) };
  render(createElement(TextCard, { text, names: knownNames([text]) }));
  expect(screen.queryByText('Ik ben Sam.')).toBeNull();
  screen.getByText('Ik ben [naam].');
  fireEvent.click(screen.getByRole('button', { name: 'Toon de namen' }));
  screen.getByText('Ik ben Sam.');
  expect(text.content).toBe('Ik ben Sam.');
});
