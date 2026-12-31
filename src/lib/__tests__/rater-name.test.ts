// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { db } from '../db';
import { useRaterIdentification } from '@/hooks/use-compare-data';

afterEach(() => localStorage.clear());

const skipName = () => {
  const { result } = renderHook(() => useRaterIdentification());
  act(() => result.current.handleRaterNameSubmit(''));
  return result.current;
};

it('telt twee docenten zonder naam op verschillende apparaten niet als één', () => {
  const first = skipName();
  expect(first).toMatchObject({ raterName: 'Docent', showRaterPrompt: false });
  // Zelfde apparaat, later opnieuw geopend
  expect(renderHook(() => useRaterIdentification()).result.current.raterId).toBe(first.raterId);
  localStorage.clear();
  expect(skipName().raterId).not.toBe(first.raterId);
});

it('laat bestaande namen en ids gelijk', () => {
  localStorage.setItem('raterName', 'Docent');
  expect(renderHook(() => useRaterIdentification()).result.current.raterId).toBe('rater-docent');
});

it('houdt je oordelen bij elkaar als je later een naam invult of de naam niet wijzigt', async () => {
  const { result } = renderHook(() => useRaterIdentification());
  act(() => result.current.handleRaterNameSubmit(''));
  const { raterId } = result.current;
  await db.judgements.add({ assignmentId: 1, textAId: 1, textBId: 2, winner: 'A', raterId, raterName: 'Docent', createdAt: new Date() });
  act(() => result.current.handleRaterNameSubmit('docent'));
  act(() => result.current.resetRaterPrompt());
  act(() => result.current.handleRaterNameSubmit('Jan'));
  expect(result.current).toMatchObject({ raterName: 'Jan', raterId, isAnonymous: false });
  await waitFor(async () => expect((await db.judgements.toArray())[0].raterName).toBe('Jan'));
  act(() => result.current.resetRaterPrompt());
  expect(result.current.raterNameInput).toBe('Jan');
  act(() => result.current.handleRaterNameSubmit());
  expect(result.current.raterId).toBe(raterId);
  // Een andere docent op dit apparaat is een andere beoordelaar
  act(() => result.current.handleRaterNameSubmit('Robin'));
  expect(result.current.raterId).toBe('rater-robin');
  act(() => result.current.handleRaterNameSubmit('Jan'));
  expect(result.current.raterId).toBe(raterId);
});

it('houdt namen met accenten en ander schrift uit elkaar, en laat een gebruikt id staan', async () => {
  const idFor = async (name: string) => {
    const { result } = renderHook(() => useRaterIdentification());
    await act(async () => { await result.current.handleRaterNameSubmit(name); });
    return result.current.raterId;
  };
  const ids = [await idFor('Jos'), await idFor('José'), await idFor('Мария'), await idFor('Олег')];
  expect(new Set(ids).size).toBe(4);
  // Eerder onder het oude id geoordeeld op dit apparaat
  localStorage.clear();
  await db.judgements.add({ assignmentId: 9, textAId: 1, textBId: 2, winner: 'A', raterId: 'rater-ren', raterName: 'René', createdAt: new Date() });
  expect(await idFor('René')).toBe('rater-ren');
  // Wie de naam al had staan vóór de wijziging, houdt zijn id
  localStorage.clear();
  localStorage.setItem('raterName', 'Zoë');
  expect(renderHook(() => useRaterIdentification()).result.current.raterId).toBe('rater-zo');
});

it('laat de ontvanger een andere naam kiezen dan de afzender, alleen voor die opdracht', async () => {
  localStorage.setItem('raterName', 'Jan');
  localStorage.setItem('afzender-7', 'jan');
  const { result } = renderHook(() => useRaterIdentification(7));
  expect(result.current.showRaterPrompt).toBe(true);
  await act(async () => { await result.current.handleRaterNameSubmit('JAN'); });
  expect(result.current.showRaterPrompt).toBe(true);
  await act(async () => { await result.current.handleRaterNameSubmit('Jan Bakker'); });
  expect(result.current).toMatchObject({ raterName: 'Jan Bakker', raterId: 'rater-jan-bakker', showRaterPrompt: false });
  expect(localStorage.getItem('raterName')).toBe('Jan');
  expect(renderHook(() => useRaterIdentification(8)).result.current.raterName).toBe('Jan');
});

it('houdt een docent zonder naam bij elkaar als een deelbestand om een naam vraagt', async () => {
  const own = renderHook(() => useRaterIdentification(1));
  act(() => { void own.result.current.handleRaterNameSubmit(''); });
  const { raterId } = own.result.current;
  localStorage.setItem('afzender-2', 'Piet');
  const received = renderHook(() => useRaterIdentification(2));
  await act(async () => { await received.result.current.handleRaterNameSubmit('Anna'); });
  expect(renderHook(() => useRaterIdentification(1)).result.current).toMatchObject({ raterName: 'Anna', raterId });
});
