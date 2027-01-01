// Keuze van het aantal vergelijkingen en de drie groepen van een eerste ronde. Alle gegevens zijn verzonnen.
import { expect, it } from 'vitest';
import { doubtText, FIVE_GROUPS, GROUPS, placeInGroups } from '../groups';
import { fiveGroups, gradeCaution, groupsOnly, minPerText, outlook, perTextOf, suggestedPerText, timeFor, workload } from '../per-text';

it('houdt 20 aan voor opdrachten zonder geldige keuze', () => {
  expect([undefined, {}, { comparisonsPerText: 0 }, { comparisonsPerText: 7.5 }, { comparisonsPerText: 99 }, { comparisonsPerText: '7' as unknown as number }].map(a => perTextOf(a, 28)))
    .toEqual([20, 20, 20, 20, 20, 20]);
  expect(perTextOf({ comparisonsPerText: 7 }, 28)).toBe(7);
  // Gekozen bij 3 teksten, daarna 7 teksten erbij
  expect([3, 10].map(n => perTextOf({ comparisonsPerText: 2 }, n))).toEqual([2, 5]);
});

it('geeft oudere opdrachten altijd cijfers en nieuwe pas vanaf gemiddeld 10', () => {
  expect(groupsOnly({}, [3, 3])).toBe(false);
  expect(groupsOnly({ comparisonsPerText: 7 }, [7, 7])).toBe(true);
  expect(groupsOnly({ comparisonsPerText: 20 }, [9, 10])).toBe(true);
  expect(groupsOnly({ comparisonsPerText: 7 }, [9, 11])).toBe(false);
});

it('rekent werk, mensen en tijd vooraf uit', () => {
  expect(workload(28, 7)).toEqual({ total: 98, raters: 1, each: 98 });
  expect(timeFor(98)).toBe('3,5 tot 6,5 uur');
  expect(timeFor(3)).toBe('5 tot 10 minuten');
  expect(timeFor(1)).toBe('5 minuten');
  expect(workload(6, 10)).toEqual({ total: 30, raters: 2, each: 15 });
  for (const n of [2, 3, 5, 8, 30]) {
    expect(workload(n, suggestedPerText(n)).raters).toBe(1);
    expect(minPerText(n)).toBeLessThanOrEqual(suggestedPerText(n));
  }
});

it('waarschuwt bij weinig vergelijkingen dat cijfers alleen richting geven', () => {
  expect([7, 10, 14].map(n => outlook(n, 28).level)).toEqual([1, 2, 3]);
  expect(gradeCaution([11, 12])).toContain('gemiddeld 11 keer');
  expect(gradeCaution([14, 20])).toBeNull();
});

const at = (theta: number, rank: number, standardError = 0.5) => ({ theta, rank, standardError });

it('maakt drie even grote groepen en merkt teksten bij een grens als twijfel', () => {
  const places = placeInGroups([at(3, 1), at(2, 2), at(1.9, 3), at(0, 4), at(-2, 5), at(-3, 6)]);
  expect(places.map(p => p.group)).toEqual([0, 0, 1, 1, 2, 2]);
  expect(places.map(p => p.doubt)).toEqual([[], [1], [0], [], [], []]);
  expect(doubtText(places[1])).toBe('Bovenste of middelste groep');
  expect(doubtText(places[0])).toBe('');
  expect(doubtText({ names: GROUPS, group: 1, doubt: [0, 2] })).toBe('Alle drie de groepen');
});

it('houdt teksten met dezelfde rang bij elkaar en kan met heel kleine groepen om', () => {
  expect(placeInGroups([at(1, 1), at(1, 1), at(1, 1), at(-3, 4)]).map(p => p.group)).toEqual([0, 0, 0, 2]);
  expect(placeInGroups([at(1, 1), at(-1, 2)]).map(p => p.group)).toEqual([0, 2]);
  expect(placeInGroups([at(0, 1), at(0, 1), at(0, 1)]).map(p => p.group)).toEqual([1, 1, 1]);
});

it('maakt vanaf gemiddeld 8 vijf groepen, maar niet met minder dan 10 teksten', () => {
  expect([[7.9, 28], [8, 28], [8, 10], [9, 9]].map(([perText, n]) => fiveGroups(perText, n))).toEqual([false, true, true, false]);
  expect([7, 8, 9, 10].map(n => outlook(n, 28).result.split(' ')[0])).toEqual(['Drie', 'Vijf', 'Vijf', 'Een']);
  expect(outlook(8, 9).result).toContain('Drie groepen');
  const places = placeInGroups(Array.from({ length: 10 }, (_, i) => at(5 - i, i + 1, 1.1)), FIVE_GROUPS);
  expect(places.map(p => p.group)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  expect(doubtText(places[2])).toBe('Bovenste of tweede groep');
  expect(doubtText({ names: FIVE_GROUPS, group: 2, doubt: [1, 3] })).toBe('Tweede, middelste of vierde groep');
});
