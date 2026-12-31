// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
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
