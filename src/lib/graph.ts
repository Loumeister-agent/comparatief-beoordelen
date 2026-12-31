import { Text, Judgement } from './db';

/** Per tekst het groepje waar zij via oordelen aan vastzit */
export function componentOf(texts: Text[], judgements: Judgement[]): Map<number, number> {
  const adj = new Map<number, number[]>(texts.map(t => [t.id!, []]));
  judgements.forEach(j => {
    adj.get(j.textAId)?.push(j.textBId);
    adj.get(j.textBId)?.push(j.textAId);
  });

  const component = new Map<number, number>();
  for (const { id: root } of texts) {
    const stack = [root!];
    while (stack.length) {
      const node = stack.pop()!;
      if (component.has(node) || !adj.has(node)) continue;
      component.set(node, root!);
      stack.push(...adj.get(node)!);
    }
  }
  return component;
}

/** Zijn alle teksten bereikbaar via oordelen? */
export const isConnected = (texts: Text[], judgements: Judgement[]): boolean =>
  new Set(componentOf(texts, judgements).values()).size <= 1;
