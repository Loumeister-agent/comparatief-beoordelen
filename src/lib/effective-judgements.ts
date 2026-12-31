// src/lib/effective-judgements.ts
import type { Judgement, Text } from './db';
import { pairKey } from './utils';

/** Wat beoordelaars zelf kozen, ook over een paar waar later een eindoordeel over viel. */
export function getOwnJudgements(all: Judgement[]): Judgement[] {
  return getEffectiveJudgements(all.filter(j => !j.isFinal));
}

export function getEffectiveJudgements(all: Judgement[]): Judgement[] {
  // groepeer per paar; niet op j.pairKey, die kan na import tekst-ids van een collega bevatten
  const byPair = new Map<string, Judgement[]>();
  for (const j of all) {
    const pk = pairKey(j.textAId, j.textBId);
    if (!byPair.has(pk)) byPair.set(pk, []);
    byPair.get(pk)!.push(j);
  }

  const effective: Judgement[] = [];

  for (const list of byPair.values()) {
    // 1) finale moderatie domineert
    const finals = list.filter(j => j.isFinal === true);
    if (finals.length > 0) {
      finals.sort((a,b) => b.createdAt.getTime() - a.createdAt.getTime());
      effective.push(finals[0]);
      continue;
    }

    // 2) anders: per rater alleen het nieuwste oordeel
    const byRater = new Map<string, Judgement>();
    for (const j of list) {
      const r = j.raterId ?? 'unknown';
      const prev = byRater.get(r);
      if (!prev || j.createdAt > prev.createdAt) {
        byRater.set(r, j);
      }
    }
    effective.push(...byRater.values());
  }

  return effective;
}

/** De paren die deze beoordelaar nog kan doen, en het totaal waar de teller naartoe loopt. Zo tellen start- en vergelijkscherm gelijk. */
export function getProgress(texts: Text[], all: Judgement[], raterId: string, targetPerText: number) {
  // Per beoordelaar telt alleen het nieuwste oordeel en een eindoordeel gaat voor: nog eens kiezen voegt niets toe
  const donePairs = new Set(
    all.filter(j => j.raterId === raterId || j.isFinal).map(j => pairKey(j.textAId, j.textBId)),
  );
  const open = texts
    .flatMap((textA, i) => texts.slice(i + 1).map(textB => ({ textA, textB })))
    .filter(p => !donePairs.has(pairKey(p.textA.id!, p.textB.id!)));
  const total = getEffectiveJudgements(all).length;
  // Elke vergelijking telt voor twee teksten, en meer dan de overgebleven paren kan niet
  const expected = Math.min(Math.ceil((texts.length * targetPerText) / 2), total + open.length);
  return { donePairs, open, total, expected };
}
