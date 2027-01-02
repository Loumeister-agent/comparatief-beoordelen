// @vitest-environment jsdom
// Vragen of de browser de opslag bewaart: wanneer, hoe vaak en wat de docent leest.
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { KeepNote } from '@/components/dashboard/KeepNote';
import { keepWork } from '../keep-storage';

const browser = (kept: boolean, answer: boolean) => {
  const storage = { persisted: vi.fn(async () => kept), persist: vi.fn(async () => answer) };
  vi.stubGlobal('navigator', Object.create(navigator, { storage: { value: storage } }));
  return storage;
};
const open = () => {
  render(createElement(KeepNote));
  const details = screen.getByText('Blijven mijn opdrachten bewaard?').closest('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
};
beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it('vraagt hooguit eens per dag, en niet als het al is toegezegd', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 2, 12) });
  const storage = browser(false, false);
  await keepWork(); await keepWork();
  expect(storage.persist).toHaveBeenCalledTimes(1);
  vi.setSystemTime(new Date(2027, 0, 3, 12));
  await keepWork();
  expect(storage.persist).toHaveBeenCalledTimes(2);
  localStorage.clear();
  const kept = browser(true, true);
  await keepWork();
  expect(kept.persist).not.toHaveBeenCalled();
});

it('werkt ook in een browser die het niet kent', async () => {
  vi.stubGlobal('navigator', Object.create(navigator, { storage: { value: undefined } }));
  await keepWork();
  open();
  await screen.findByText(/Ze staan alleen in deze browser/);
  expect(screen.queryByRole('button')).toBeNull();
});

it('noemt bij toezegging en bij weigering de back-up', async () => {
  browser(false, false);
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Vraag de browser ze te bewaren' }));
  await screen.findByText(/heeft dit niet toegezegd/);
  screen.getByText(/Maak dus een back-up/);
  cleanup();
  browser(false, true);
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Vraag de browser ze te bewaren' }));
  await screen.findByText(/ruimt je opdrachten niet uit zichzelf op.*Maak dus ook een back-up/);
  expect(screen.queryByRole('button')).toBeNull();
});
