// De berekening van de rangorde mag niet doorschieten (issue 54). Alle gegevens zijn verzonnen.
import { describe, expect, it } from 'vitest';
import { calculateBradleyTerry } from '../bradley-terry';
import type { Judgement, Text } from '../db';
import { calculateSplitHalfReliability } from '../split-half';

const mkTexts = (n: number): Text[] => Array.from({ length: n }, (_, i) =>
  ({ id: i + 1, assignmentId: 1, content: '', originalFilename: '', anonymizedName: `Tekst ${i + 1}`, createdAt: new Date() }));
const vote = (textAId: number, textBId: number, winner: Judgement['winner'], rater = 1): Judgement =>
  ({ assignmentId: 1, textAId, textBId, winner, raterId: `r${rater}`, createdAt: new Date() });
const byId = (n: number, judgements: Judgement[], lambda?: number) =>
  calculateBradleyTerry(mkTexts(n), judgements, lambda).sort((a, b) => a.textId - b.textId);

describe('berekening van de rangorde', () => {
  it.each([[3, 1], [4, 1], [9, 2]])('zet de tekst die %i keer wint en %i keer verliest bovenaan', (wins, losses) => {
    const judgements = [...Array(wins).fill('A'), ...Array(losses).fill('B')].map((w, i) => vote(1, 2, w, i));
    const [a, b] = byId(2, judgements);
    expect(a.rank).toBe(1);
    expect(a.theta).toBeCloseTo(-b.theta, 6);
    // Op de juiste oplossing houden de keuzes en de demping (lambda) elkaar in evenwicht
    expect(wins - (wins + losses) / (1 + Math.exp(b.theta - a.theta)) - 0.1 * a.theta).toBeCloseTo(0, 5);
  });

  it('geeft bij 3 keer A en 1 keer B de juiste scores', () => {
    const [a, b] = byId(2, [vote(1, 2, 'A', 1), vote(1, 2, 'A', 2), vote(1, 2, 'A', 3), vote(1, 2, 'B', 4)]);
    expect(a.theta).toBeCloseTo(0.52, 2);
    expect(a.grade).toBeGreaterThan(b.grade);
  });

  it('vindt de juiste scores bij sterk ongelijke aantallen, waar een hele rekenstap doorschiet', () => {
    // Elke tekst wint altijd van de volgende; zonder halveren van de stap komt deze berekening niet tot een uitkomst
    const wins = [[1, 2, 19], [2, 3, 47], [3, 4, 31], [4, 5, 21], [5, 6, 8], [6, 7, 7], [7, 8, 2], [1, 8, 3]];
    const judgements = wins.flatMap(([a, b, times]) => Array.from({ length: times }, (_, i) => vote(a, b, 'A', i)));
    const expected = [9.12, 6.13, 2.74, -0.05, -2.42, -3.84, -5.45, -6.24];
    byId(8, judgements).forEach((r, i) => expect(r.theta).toBeCloseTo(expected[i], 1));
  });

  it('laat de cijfers staan van een opdracht die al goed uitkwam', () => {
    // Waarden uit de berekening van vóór issue 54
    const judgements = [1, 2].flatMap((r) => mkTexts(8).flatMap(({ id: a }) => [1, 2, 3].map((step) => {
      const b = ((a! + step - 1) % 8) + 1;
      const surprise = (a! * 3 + step * 5 + r) % 7 === 0;
      return vote(a!, b, (a! + step + r) % 11 === 0 ? 'EQUAL' : (a! < b) !== surprise ? 'A' : 'B', r);
    })));
    const results = byId(8, judgements);
    expect(results.map((r) => r.grade)).toEqual([8.6, 8.4, 8, 6.9, 6.8, 6.6, 5.5, 5.2]);
    expect(results.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(calculateSplitHalfReliability(mkTexts(8), judgements)!.coefficient).toBeCloseTo(0.6744186, 6);
  });
});
