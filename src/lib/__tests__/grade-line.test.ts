import { describe, expect, it } from 'vitest';
import { gradePosition, gradeRange, shortName, stackLevels } from '../grade-line';

describe('cijferlijn', () => {
  it('loopt van heel cijfer tot heel cijfer, minstens vier breed en binnen 1 tot 10', () => {
    expect(gradeRange([4.5, 8.9])).toEqual([4, 9]);
    expect(gradeRange([7, 7, 7])).toEqual([5, 9]);
    expect(gradeRange([10, 9.8])).toEqual([6, 10]);
    expect(gradeRange([1, 1.2])).toEqual([1, 5]);
    expect(gradeRange([])).toEqual([5, 9]);
  });

  it('zet een cijfer naar verhouding neer en nooit buiten de lijn', () => {
    expect(gradePosition(6.5, [4, 9])).toBe(50);
    expect(gradePosition(-Infinity, [4, 9])).toBe(0);
    expect(gradePosition(Infinity, [4, 9])).toBe(100);
  });

  it('stapelt alleen bladen die elkaar raken', () => {
    expect(stackLevels([50, 50, 53, 70], 5)).toEqual([0, 1, 2, 0]);
  });

  it('kort namen in tot wat op een blad past', () => {
    expect(['Tekst 12', 'Sam Voorbeeld', 'noor'].map(shortName)).toEqual(['12', 'SV', 'N']);
  });
});
