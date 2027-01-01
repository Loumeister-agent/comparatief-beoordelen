// @vitest-environment jsdom
// Alle namen en opmerkingen zijn verzonnen.
import { createElement, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { CommentField } from '@/components/compare/CommentField';
import type { Judgement, Text } from '../db';
import { reusableRemarks } from '../remarks';

const j = (a: number, b: number, commentA?: string, commentB?: string, comment?: string) =>
  ({ assignmentId: 1, textAId: a, textBId: b, winner: 'A', commentA, commentB, comment, createdAt: new Date() }) as Judgement;

afterEach(cleanup);

it('laat weg wat over een tekst in beeld gaat of een naam bevat, en zet de vaakst gebruikte eerst', () => {
  const own = [
    j(3, 4, 'Geef een voorbeeld.', 'Sam legt het goed uit'),
    j(1, 3, 'Over tekst een'),
    j(5, 6, 'Let op de alinea’s', 'geef een voorbeeld'),
    j(4, 2, 'over tekst een!', 'Over tekst twee'), // dezelfde opmerking als bij tekst 1, ook elders gegeven
    j(6, 7, undefined, undefined, 'Oude opmerking'),
    j(3, 5, 'Beter dan tekst 4', '  '),
  ];
  expect(reusableRemarks(own, [1, 2], new Set(['sam']))).toEqual(['Geef een voorbeeld.', 'Oude opmerking', 'Let op de alinea’s']);
  expect(reusableRemarks([], [1, 2], new Set())).toEqual([]);
});

it('neemt een opmerking over zonder te wissen wat er staat', () => {
  const Field = () => {
    const [value, setValue] = useState('Al getypt');
    return createElement(CommentField, { text: { id: 1, anonymizedName: 'Tekst 1' } as Text, value, onChange: setValue, readOnly: false, remarks: ['Geef een voorbeeld'] });
  };
  render(createElement(Field));
  fireEvent.click(screen.getByRole('button', { name: 'Geef een voorbeeld' }));
  expect(screen.getByRole('textbox')).toHaveProperty('value', 'Al getypt\nGeef een voorbeeld');
  expect(screen.queryByRole('button')).toBeNull();
});
