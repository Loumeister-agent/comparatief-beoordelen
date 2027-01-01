// @vitest-environment jsdom
// Norm voor genoeg vergelijkingen, en de paarkeuze die daar naartoe werkt. Alle gegevens zijn verzonnen.
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { enoughForGrade, neededLabel } from '../enough-for-grade';
import { calculateDynamicBatchSize, nextPairs } from '@/hooks/use-compare-data';
import { calculateBradleyTerry } from '../bradley-terry';
import type { Judgement, Text } from '../db';
import { isConnected } from '../graph';
import {
  comparisonAdvice, comparisonLabel, comparisonsLeft, countPerText, countRaters, getCountedJudgements, getProgress, getReliabilityStatus, needsMoreRaters, whatHelps,
} from '../reliability-status';
import { suggestedPerText } from '../per-text';
import { pairKey } from '../utils';

const N = 20; // het aantal dat vroeger vast stond en voor oudere opdrachten blijft gelden
const times = (n: number, count: number) => new Array<number>(n).fill(count);
const mkTexts = (n: number): Text[] => Array.from({ length: n }, (_, i) =>
  ({ id: i + 1, assignmentId: 1, content: '', originalFilename: '', anonymizedName: `Tekst ${i + 1}`, createdAt: new Date() }));
const vote = (raterId: string, textAId: number, textBId: number, isFinal = false): Judgement =>
  ({ assignmentId: 1, textAId, textBId, winner: 'A', raterId, isFinal, createdAt: new Date() });

describe('norm', () => {
  it('vraagt gemiddeld 20 vergelijkingen per tekst: het aantal teksten keer 10', () => {
    expect(comparisonsLeft(times(25, 0), N)).toBe(250);
    expect(getReliabilityStatus(times(25, 19), true, N)).toBe('moderate');
    expect(getReliabilityStatus(times(25, 20), true, N)).toBe('reliable');
    expect(getReliabilityStatus([18, 22, 20], true, N)).toBe('reliable');
    expect(getReliabilityStatus(times(25, 13), true, N)).toBe('insufficient');
    expect(getReliabilityStatus([], true, N)).toBe('insufficient');
  });

  it('is niet gehaald zonder verbonden netwerk of met een tekst die achterblijft', () => {
    expect(getReliabilityStatus(times(25, 30), false, N)).toBe('insufficient');
    expect(getReliabilityStatus([13, 30, 30], true, N)).toBe('insufficient');
    expect(comparisonsLeft([13, 30, 30], N)).toBe(1);
  });

  it('noemt elke tekst vaak genoeg vergeleken zodra de groep de norm haalt', () => {
    expect([13, 14, 20].map(c => comparisonLabel(c, false, N)))
      .toEqual(['Onvoldoende gegevens', 'Nog enkele vergelijkingen nodig', 'Vaak genoeg vergeleken']);
    expect(comparisonLabel(17, true, N)).toBe('Vaak genoeg vergeleken');
  });

  it('zegt wanneer er collega\'s bij moeten en hoeveel ieder doet', () => {
    expect([needsMoreRaters(20, 1, N), needsMoreRaters(21, 1, N), needsMoreRaters(11, 2, N), needsMoreRaters(10, 2, N)]).toEqual([true, false, false, true]);
    expect(comparisonAdvice(times(6, 0), 1, N)).toContain('minstens 4 beoordelaars voor nodig, ieder ca. 15 vergelijkingen');
    expect(comparisonAdvice(times(25, 0), 1, N)).toBe('Doel: elke tekst gemiddeld 20 keer vergelijken. Dat zijn ca. 250 vergelijkingen. Met een collega erbij is dat ca. 125 per persoon.');
    expect(comparisonAdvice(times(25, 0), 2, N)).toBe('Doel: elke tekst gemiddeld 20 keer vergelijken. Dat zijn samen ca. 250 vergelijkingen, met 2 beoordelaars ca. 125 per persoon.');
  });

  it('telt alleen wie al iets koos als beoordelaar', () => {
    expect(countRaters([])).toBe(1);
    expect(countRaters([{ ...vote('x', 1, 2), raterId: undefined }])).toBe(1);
    expect(countRaters([vote('sam', 1, 2), vote('robin', 1, 2), vote('noor', 1, 3, true)])).toBe(2);
  });

  it('telt vergelijkingen niet lager door een eindoordeel', () => {
    const own = [vote('sam', 1, 2), vote('robin', 2, 1), vote('sam', 2, 3)];
    expect(countPerText(mkTexts(3), getCountedJudgements(own))).toEqual([2, 3, 1]);
    const all = [...own, vote('sam', 1, 2, true), vote('sam', 1, 3, true), vote('robin', 1, 3, true)];
    expect(countPerText(mkTexts(3), getCountedJudgements(all))).toEqual([3, 3, 2]);
  });
});

describe('als je paren op zijn', () => {
  const allPairs = (n: number) => mkTexts(n).flatMap(a => mkTexts(n).filter(b => b.id! > a.id!).map(b => [a.id!, b.id!]));
  const did = (raterId: string, n: number, count = Infinity) => allPairs(n).slice(0, count).map(([a, b]) => vote(raterId, a, b));

  // Aantallen volgen uit de norm, zodat deze tests blijven kloppen als die verandert
  const SOLO = N + 1; // één beoordelaar haalt met alle paren precies de norm
  const DUO = Math.ceil(N / 2) + 1; // twee beoordelaars halen hem samen

  it('vraagt alleen om een collega als die er nog bij moet', () => {
    const texts = mkTexts(3);
    expect(whatHelps(texts, did('sam', 3), 'sam', false, N)).toEqual({ text: 'Laat ook een collega meebeoordelen.', button: 'Deel met collega' });
    expect(whatHelps(texts, [...did('sam', 3), ...did('joost', 3, 1)], 'sam', false, N).text).toBe('Laat nog een collega meebeoordelen.');
    expect(whatHelps(texts, did('sam', 3), 'sam', true, N)).toEqual({ text: 'Stuur je oordelen terug naar je collega.', button: 'Stuur terug' });
  });

  it('verwijst naar de collega die nog paren over heeft', () => {
    const two = [...did('sam', DUO), ...did('joost', DUO, 1)];
    expect(whatHelps(mkTexts(DUO), two, 'sam', false, N)).toEqual({ text: 'Vraag je collega om verder te vergelijken: die heeft nog paren over.' });
    expect(whatHelps(mkTexts(DUO), [...two, ...did('noor', DUO, 1)], 'sam', false, N).text).toMatch(/^Vraag je collega's/);
  });

  it('biedt niets meer aan zodra de norm is gehaald, behalve voor een tekst die achterblijft', () => {
    const done = did('sam', SOLO);
    expect(getProgress(mkTexts(SOLO), done, 'robin', N).open).toEqual([]);
    // Een later toegevoegde tekst hangt eerst los; ook dan helpen alleen paren met die tekst
    const late = SOLO + 1;
    const both = [...done, ...did('joost', SOLO)];
    expect(getProgress(mkTexts(late), both, 'robin', N).open).toHaveLength(SOLO);
    const { open } = getProgress(mkTexts(late), [...both, vote('sam', 1, late)], 'robin', N);
    expect(open).toHaveLength(SOLO);
    expect(open.every(p => p.textB.id === late)).toBe(true);
  });
});

/** Laat beoordelaars na elkaar de voorgestelde paren doen, tot de paarkeuze stopt of het maximum per persoon is bereikt */
function judge(n: number, raters: string[], start: Judgement[] = [], max = Infinity, perText = N, planned = 1) {
  const texts = mkTexts(n);
  const judgements = [...start];
  for (const raterId of raters) {
    const done = new Set(judgements.filter(j => j.raterId === raterId).map(j => pairKey(j.textAId, j.textBId)));
    for (let pairs = [], mine = 0; mine < max;) {
      const { open, expected, goal } = getProgress(texts, judgements, raterId, perText, planned);
      const fit = calculateBradleyTerry(texts, judgements, 0.3);
      const bt = { theta: new Map(fit.map(r => [r.textId, r.theta])), se: new Map(fit.map(r => [r.textId, r.standardError])) };
      pairs = nextPairs(texts, goal.judgements, goal.counts, calculateDynamicBatchSize(goal.counts, goal.perText), bt, open, done, goal.perText, goal.least)
        .slice(0, expected - getCountedJudgements(judgements).length);
      if (pairs.length === 0) break;
      for (const { textA, textB } of pairs.slice(0, max - mine)) {
        const [a, b] = [textA.id!, textB.id!];
        expect(done.has(pairKey(a, b))).toBe(false);
        done.add(pairKey(a, b));
        // De hoogste wint meestal; om de zoveel paren niet
        judgements.push({ ...vote(raterId, a, b), winner: (a > b) === ((a * 7 + b * 3) % 5 > 0) ? 'A' : 'B' });
        mine++;
      }
    }
  }
  const counts = countPerText(texts, judgements);
  return { judgements, counts, status: getReliabilityStatus(counts, isConnected(texts, judgements), perText) };
}

describe('paarkeuze', () => {
  it('gaat bij een klas van 25 door tot de norm en stopt daar', () => {
    const { judgements, status } = judge(25, ['sam']);
    expect(status).toBe('reliable');
    expect(judgements.length).toBeGreaterThanOrEqual(250);
    expect(judgements.length).toBeLessThanOrEqual(260);
  });

  it('stopt bij het aantal dat de docent koos, ook als één docent alle paren nodig heeft', () => {
    const first = judge(28, ['sam'], [], Infinity, 7);
    expect(first.status).toBe('reliable');
    expect(first.judgements.length).toBeGreaterThanOrEqual(98);
    expect(first.judgements.length).toBeLessThanOrEqual(102);
    // Het voorstel is voor elke groepsgrootte alleen haalbaar
    for (const n of [2, 3, 5, 6, 8, 12]) expect(judge(n, ['sam'], [], Infinity, suggestedPerText(n)).status).toBe('reliable');
    // Doorgaan telt verder op de eerste ronde
    const more = judge(28, ['sam'], first.judgements, Infinity, 10);
    expect(more.status).toBe('reliable');
    expect(more.judgements.length).toBeLessThanOrEqual(144);
  });

  it('haalt de norm met een kleine groep pas met genoeg beoordelaars', () => {
    expect(judge(6, ['a'])).toMatchObject({ status: 'insufficient', counts: times(6, 5) });
    expect(judge(6, ['a', 'b', 'c']).status).toBe('moderate');
    expect(judge(6, ['a', 'b', 'c', 'd'])).toMatchObject({ status: 'reliable', counts: times(6, 20) });
  });

  it('laat twee collega\'s die los van elkaar de helft doen samen op de norm uitkomen', () => {
    const half = (rater: string) => judge(25, [rater], [], 125).judgements;
    const { judgements, status } = judge(25, ['a', 'b'], [...half('a'), ...half('b')]);
    expect(status).toBe('reliable');
    expect(judgements.length).toBeLessThanOrEqual(260);
  });

  it('biedt de laatste open paren aan als geen daarvan een tekst bevat die achterblijft', () => {
    const texts = mkTexts(4);
    const open = [{ textA: texts[2], textB: texts[3] }];
    const done = new Set(['1-2', '1-3', '1-4', '2-3', '2-4']);
    const judgements = [...done].map(k => vote('sam', +k[0], +k[2]));
    const fit = new Map(texts.map(t => [t.id!, 0]));
    // Tekst 1 en 2 blijven achter, maar met die teksten deed deze beoordelaar alles al
    expect(nextPairs(texts, judgements, [18, 19, 21, 20], 2, { theta: fit, se: fit }, open, done, N)).toHaveLength(1);
  });

  it('biedt na een late toevoeging alleen paren met de nieuwe tekst aan', () => {
    const raters = ['a', 'b', 'c'];
    const start = judge(12, raters).judgements;
    const { judgements, counts } = judge(13, ['a'], start);
    const added = judgements.slice(start.length);
    // De eerste verbindt de nieuwe tekst en houdt het gemiddelde bij; daarna helpt alleen de nieuwe tekst nog
    expect(added.length).toBeLessThanOrEqual(20);
    expect(counts[12]).toBe(12);
    expect(judge(13, ['b'], judgements).status).toBe('reliable');
  });

  it('verbindt eerst losse groepjes, ook als elke tekst al vaak genoeg is vergeleken', () => {
    const block = (from: number) => ['a', 'b', 'c', 'd'].flatMap(r =>
      Array.from({ length: 6 }, (_, i) => Array.from({ length: 5 - i }, (_, k) => vote(r, from + i, from + i + k + 1))).flat());
    const { judgements, status } = judge(12, ['a'], [...block(1), ...block(7)]);
    expect(status).toBe('reliable');
    expect(judgements.length).toBeGreaterThan(120);
  });

  it('noemt na een late toevoeging vooraf het aantal dat het ook wordt', () => {
    for (const [n, perText, added] of [[25, 10, 1], [12, 7, 1], [12, 7, 2], [28, 7, 3], [12, 5, 1]]) {
      const start = judge(n, ['sam'], [], Infinity, perText).judgements;
      const { expected } = getProgress(mkTexts(n + added), start, 'sam', perText);
      const { judgements, status } = judge(n + added, ['sam'], start, Infinity, perText);
      expect(status).toBe('reliable');
      // Bij een paar nieuwe teksten tegelijk kan het er een schelen; er staat ook "ca."
      expect(Math.abs(judgements.length - expected), `${n} teksten, ${added} erbij`).toBeLessThanOrEqual(added > 1 ? 1 : 0);
    }
  });

  it('rekent bij een heel kleine groep niet te veel, want collega\'s doen dezelfde paren', () => {
    expect([[6, 20], [8, 20], [6, 14]].map(([n, p]) => comparisonsLeft(times(n, 0), p))).toEqual([60, 80, 42]);
  });

  it('laat ieder bij samen beoordelen stoppen bij het beloofde deel, en samen is dat genoeg', () => {
    for (const [n, perText, planned, each] of [[12, 14, 2, 42], [6, 7, 2, 11], [25, 10, 2, 63], [6, 14, 3, 14], [28, 7, 2, 49], [25, 7, 2, 44], [8, 10, 2, 20]]) {
      const texts = mkTexts(n);
      const names = ['a', 'b', 'c'].slice(0, planned);
      const parts = names.map(r => judge(n, [r], [], each, perText, planned).judgements);
      expect(getProgress(texts, [], 'a', perText, planned)).toMatchObject({ expected: each, shareDone: false });
      expect(getProgress(texts, parts[0], 'a', perText, planned)).toMatchObject({ expected: each, shareDone: true });
      // Zonder afspraak om te delen loopt het gewoon door
      expect(getProgress(texts, parts[0], 'a', perText).shareDone).toBe(false);
      const all = parts.flat();
      const counts = countPerText(texts, all);
      expect(getProgress(texts, all, 'a', perText, planned).shareDone).toBe(false);
      // De paarkeuze loot: bij 6 teksten bleef in 12 van 2000 keer nog één keuze over, bij de andere gevallen nooit
      expect(isConnected(texts, all)).toBe(true);
      expect(comparisonsLeft(counts, perText)).toBeLessThanOrEqual(n === 6 ? 1 : 0);
      expect(counts.reduce((x, y) => x + y, 0) / n).toBeLessThan(perText + 1);
    }
  });

  /** Stap voor stap: wie doet mee na elke keuze */
  const steps = (texts: Text[], all: Judgement[], from: number, perText: number) =>
    Array.from({ length: all.length - from + 1 }, (_, i) => enoughForGrade(texts, all.slice(0, from + i), perText));

  /** Eerst n teksten met deze keuzes, daarna komt de rest erbij; wat judge daarna toevoegt is van nu */
  const before = (judgements: Judgement[]) => judgements.map(j => ({ ...j, createdAt: new Date(1000) }));
  const addedLater = (n: number, added: number) => mkTexts(n + added).map(t => ({ ...t, createdAt: new Date(t.id! > n ? 2000 : 0) }));

  it('houdt in een gewone ronde aan het eind niemand achter, en onderweg bijna nooit', () => {
    let held = 0, states = 0;
    for (const [n, perText] of [[2, 1], [3, 2], [4, 3], [6, 5], [12, 7], [12, 10], [25, 20]]) {
      const { judgements, counts } = judge(n, ['sam'], [], Infinity, perText);
      expect(Math.min(...counts)).toBeGreaterThan(0);
      const all = steps(mkTexts(n), judgements, 1, perText);
      expect(all.at(-1)!.placed).toHaveLength(n);
      for (const [i, { placed }] of all.entries()) {
        states++;
        if (placed.length < countPerText(mkTexts(n), judgements.slice(0, i + 1)).filter(c => c > 0).length) held++;
      }
    }
    expect(held / states).toBeLessThan(0.05);
  });

  it('laat nieuwe teksten elkaar niet de uitslag in trekken', () => {
    for (const [n, perText, added] of [[12, 10, 1], [12, 10, 3], [12, 10, 5], [12, 7, 2], [25, 7, 4], [6, 5, 14]]) {
      const start = before(judge(n, ['sam'], [], Infinity, perText).judgements);
      const texts = addedLater(n, added);
      const needed = Math.min(3, Math.floor(perText / 2));
      const { judgements } = judge(n + added, ['sam'], start, Infinity, perText);
      const all = steps(texts, judgements, start.length, perText);
      expect(all[0].placed).toHaveLength(n);
      expect([...all[0].left.values()]).toEqual(times(added, needed));
      for (const [i, { placed, left }] of all.entries()) {
        const ids = new Set(placed.map(t => t.id!));
        const inside = judgements.slice(0, start.length + i).filter(j => ids.has(j.textAId) && ids.has(j.textBId));
        expect(placed.filter(t => t.id! <= n)).toHaveLength(n); // de klas zelf verliest niemand
        expect(Math.min(...countPerText(placed, inside))).toBeGreaterThanOrEqual(needed);
        expect(isConnected(placed, inside)).toBe(true);
        for (const l of left.values()) expect(l).toBeLessThanOrEqual(needed);
        // Nieuwe teksten houden niet alleen elkaar overeind: een van hen heeft genoeg aan de klas, of is ruim vergeleken
        const part = judgements.slice(0, start.length + i);
        const withClass = (id: number) => part.filter(j => (j.textAId === id && j.textBId <= n) || (j.textBId === id && j.textAId <= n)).length;
        const added = placed.filter(t => t.id! > n);
        if (added.length) expect(added.some(t => withClass(t.id!) >= needed || countPerText([t], part)[0] >= 4)).toBe(true);
      }
      expect(all.at(-1)!.placed).toHaveLength(n + added); // en iedereen komt erbij
    }
  });

  it('houdt een uitslag als de opdracht met een paar teksten begon en de rest later kwam', () => {
    for (const [n, done, added, perText] of [[2, 1, 3, 7], [2, 1, 22, 10], [3, 3, 4, 7], [3, 2, 22, 10], [3, 3, 9, 20], [5, 4, 12, 7], [12, 1, 13, 10]]) {
      const start = before(judge(n, ['sam'], [], done, perText).judgements);
      const { judgements } = judge(n + added, ['sam'], start, Infinity, perText);
      const texts = addedLater(n, added);
      const all = steps(texts, judgements, start.length, perText);
      // Onderweg heeft bijna iedereen die al aan de beurt was een plek, net als in een gewone ronde
      for (const [i, { placed }] of all.entries()) {
        const compared = countPerText(texts, judgements.slice(0, start.length + i)).filter(c => c > 0).length;
        expect(placed.length, `${n} + ${added} na ${i}`).toBeGreaterThanOrEqual(compared * 0.75);
      }
      expect(all.at(-1)!.placed, `${n} + ${added}`).toHaveLength(n + added);
    }
  });

  it('neemt een nieuwe leerling het cijfer niet weer af als je het aantal ophoogt of er nog een bij komt', () => {
    for (let run = 0; run < 5; run++) {
      const first = before(judge(12, ['sam'], [], Infinity, 7).judgements);
      const late = judge(16, ['sam'], first, Infinity, 7).judgements;
      const more = judge(17, ['sam'], late, Infinity, 10).judgements;
      const texts = addedLater(12, 5);
      for (const { placed } of steps(texts, more, late.length, 10)) expect(placed.filter(t => t.id! <= 16)).toHaveLength(16);
    }
  });

  it('meldt een ronde pas klaar als iedereen een plek heeft', () => {
    for (const [n, perText, added] of [[12, 6, 3], [20, 6, 3], [12, 5, 3], [12, 7, 3], [25, 10, 10], [5, 4, 2], [6, 5, 14]]) {
      for (let run = 0; run < 3; run++) {
        const start = before(judge(n, ['sam'], [], Infinity, perText).judgements);
        const texts = addedLater(n, added);
        const { judgements, status } = judge(n + added, ['sam'], start, Infinity, perText);
        expect(status).toBe('reliable');
        expect(enoughForGrade(texts, judgements, perText).left.size, `${n} + ${added} bij ${perText}`).toBe(0);
      }
    }
  });

  it('heeft na "nog N" vergelijkingen ook echt een plek, en N stijgt nooit', () => {
    for (const [n, perText, done] of [[11, 6, 30], [13, 7, 35], [12, 7, 33], [12, 7, 42], [12, 10, 60]]) {
      const start = before(judge(n, ['sam'], [], done, perText).judgements);
      const texts = addedLater(n, 1);
      // Tegen teksten die meedoen: door de loting deed tekst 1 in 1 op de paar duizend keer zelf nog niet mee, en dan telt hij terecht niet
      const { placed } = enoughForGrade(texts, start, perText);
      const lefts = Array.from({ length: 4 }, (_, k) =>
        enoughForGrade(texts, [...start, ...placed.slice(0, k).map(t => vote('sam', t.id!, n + 1))], perText).left.get(n + 1));
      expect(lefts, `${n} teksten, ${done} keuzes`).toEqual([3, 2, 1, undefined]);
    }
  });

  it('noemt bij het doel hetzelfde totaal als de teller, ook met een later toegevoegde tekst', () => {
    const start = judge(12, ['sam'], [], Infinity, 10).judgements;
    const { counts, expected } = getProgress(mkTexts(13), start, 'sam', 10);
    expect(expected).toBe(67);
    expect(comparisonAdvice(counts, 1, 10)).toContain('Dat zijn ca. 67 vergelijkingen.');
  });

  it('houdt twee losse groepen die allebei klaar zijn', () => {
    const block = (from: number) => ['a', 'b'].flatMap(r => Array.from({ length: 6 }, (_, i) =>
      Array.from({ length: 5 - i }, (_, k) => vote(r, from + i, from + i + k + 1))).flat());
    expect(enoughForGrade(mkTexts(12), [...block(1), ...block(7)], 10).placed).toHaveLength(12);
    expect([neededLabel(3, 'groep'), neededLabel(1, 'cijfer')]).toEqual(['Nog 3 vergelijkingen nodig voor een groep', 'Nog 1 vergelijking nodig voor een cijfer']);
  });
});
