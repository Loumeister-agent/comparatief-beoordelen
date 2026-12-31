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
