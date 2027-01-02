// Een pdf met de teksten van de hele klas: per blad of daar een nieuwe leerling begint.

/** Elke zoveel bladen een nieuwe leerling */
export const everyPages = (total: number, perStudent: number): boolean[] =>
  Array.from({ length: total }, (_, i) => i % perStudent === 0);

/**
 * Zet het begin van een leerling op dit blad aan of uit. De bladen erna schuiven mee: schreef een leerling een blad
 * meer of minder, dan klopt de rest meteen weer. Wat ervoor staat, verandert niet.
 */
export function toggleStart(starts: boolean[], page: number, perStudent: number): boolean[] {
  if (page === 0) return starts; // het eerste blad is altijd een begin
  const from = starts[page] ? page + 1 : page;
  return starts.map((start, i) => i < page ? start : i >= from && (i - from) % perStudent === 0);
}

/** De bladen per leerling */
export const groupPages = <T>(pages: T[], starts: boolean[]): T[][] =>
  pages.reduce<T[][]>((groups, page, i) => {
    if (i === 0 || starts[i]) groups.push([page]);
    else groups.at(-1)!.push(page);
    return groups;
  }, []);

/** Hoeveel bladen de meeste leerlingen nu hebben */
export function usualSize(starts: boolean[]): number {
  const sizes = groupPages(starts, starts).map((g) => g.length);
  const count = (size: number) => sizes.filter((s) => s === size).length;
  return sizes.reduce((best, size) => count(size) > count(best) ? size : best);
}

/**
 * Verdeelt de bladen van een scan (own) opnieuw over de rijen. Alleen wat er nog staat: een weggehaald blad komt niet terug.
 * Een foto die de docent bij een blad voegde, blijft bij dat blad.
 */
export function regroup<T>(rows: T[][], own: Set<T>, starts: boolean[]): T[][] {
  const mine = rows.filter((row) => row.some((f) => own.has(f)));
  const sheets = mine.flatMap((row) => {
    const first = row.findIndex((f) => own.has(f));
    return row.slice(first).reduce<T[][]>((units, f) => {
      if (own.has(f)) units.push(units.length ? [f] : [...row.slice(0, first), f]);
      else units.at(-1)!.push(f);
      return units;
    }, []);
  });
  const at = rows.indexOf(mine[0]);
  return [...rows.slice(0, at), ...groupPages(sheets, starts).map((units) => units.flat()), ...rows.slice(at).filter((row) => !mine.includes(row))];
}
