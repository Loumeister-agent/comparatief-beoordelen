// @vitest-environment jsdom
// Alle namen en opmerkingen zijn verzonnen.
import { createElement, useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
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

it('kijkt per regel, en is bij namen die ook een woord zijn streng', () => {
  const own = [j(1, 5, 'Let op alinea’s'), j(3, 4, 'Mooi begin\nLet op alinea’s', 'Jong legt het goed uit')];
  expect(reusableRemarks(own, [1, 2], new Set(['jong']))).toEqual(['Mooi begin']);
});

it('neemt een opmerking over zonder te wissen wat er staat', () => {
  const Field = () => {
    const [value, setValue] = useState('Al getypt');
    return createElement(CommentField, { text: { id: 1, anonymizedName: 'Tekst 1' } as Text, value, onChange: setValue, readOnly: false, remarks: ['Geef een voorbeeld'] });
  };
  render(createElement(Field));
  fireEvent.focus(screen.getByRole('textbox'));
  const chip = screen.getByRole('button', { name: 'Geef een voorbeeld' });
  expect(chip.closest('[data-no-shortcuts]')).not.toBeNull();
  chip.focus();
  fireEvent.click(chip);
  expect(document.activeElement).toBe(screen.getByRole('textbox'));
  expect(screen.getByRole('textbox')).toHaveProperty('value', 'Al getypt\nGeef een voorbeeld');
  expect(screen.queryByRole('button')).toBeNull();
});

it('klapt niet in als je het veld verlaat, anders verschuift de pagina onder je klik', () => {
  render(createElement(CommentField, { text: { id: 1, anonymizedName: 'Tekst 1' } as Text, value: '', onChange: () => {}, readOnly: false, remarks: ['Geef een voorbeeld'] }));
  expect(screen.queryByRole('button')).toBeNull();
  const field = screen.getByRole('textbox');
  fireEvent.focus(field);
  fireEvent.blur(field);
  expect(screen.getByRole('button', { name: 'Geef een voorbeeld' }).closest('.hidden')).toBeNull();
});

it('voegt met een dubbelklik op een keuze er een in, en schuift pas daarna naar het veld', () => {
  vi.useFakeTimers();
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  const onChange = vi.fn();
  render(createElement(CommentField, { text: { id: 1, anonymizedName: 'Tekst 1' } as Text, value: '', onChange, readOnly: false, remarks: ['Geef een voorbeeld'] }));
  const field = screen.getByRole('textbox');
  fireEvent.focus(field);
  field.focus();
  fireEvent.click(field, { detail: 1 });
  vi.advanceTimersByTime(400);
  expect(scroll).not.toHaveBeenCalled();
  vi.advanceTimersByTime(100);
  expect(scroll).toHaveBeenCalledOnce();
  fireEvent.click(field, { detail: 1 });
  fireEvent.pointerDown(field); // opnieuw indrukken en slepen
  vi.advanceTimersByTime(600);
  expect(scroll).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button'), { detail: 1 });
  fireEvent.click(screen.getByRole('button'), { detail: 2 });
  expect(onChange).toHaveBeenCalledOnce();
  vi.useRealTimers();
});

it('houdt een gekozen opmerking even op haar plek, zodat de tweede klik van een dubbelklik niet ernaast landt', () => {
  vi.useFakeTimers();
  const Field = () => {
    const [value, onChange] = useState('');
    return createElement(CommentField, { text: { id: 1, anonymizedName: 'Tekst 1' } as Text, value, onChange, readOnly: false, remarks: ['Geef een voorbeeld'] });
  };
  render(createElement(Field));
  const field = screen.getByRole('textbox') as HTMLTextAreaElement;
  act(() => field.focus());
  const button = screen.getByRole('button');
  fireEvent.click(button, { detail: 1 });
  expect(screen.getByRole('button')).toBe(button);
  expect(fireEvent.mouseDown(button)).toBe(false); // het veld houdt de aandacht
  fireEvent.click(button, { detail: 2 });
  expect(field.value).toBe('Geef een voorbeeld');
  expect(document.activeElement).toBe(field);
  act(() => { vi.advanceTimersByTime(600); });
  expect(screen.queryByRole('button')).toBeNull();
  vi.useRealTimers();
});
