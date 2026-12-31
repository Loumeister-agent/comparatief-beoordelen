// De plek van teksten op de cijferlijn van het resultatenscherm. Rekent niet aan cijfers, tekent ze alleen.

/** Hele cijfers waarbinnen alles past, minstens vier breed zodat kleine verschillen klein ogen */
export function gradeRange(grades: number[]): [number, number] {
  if (grades.length === 0) return [5, 9];
  let lo = Math.floor(Math.min(...grades));
  let hi = Math.ceil(Math.max(...grades));
  while (hi - lo < 4) {
    if (hi < 10) hi++;
    if (hi - lo < 4 && lo > 1) lo--;
  }
  return [lo, hi];
}

/** Plek op de lijn in procenten, nooit erbuiten */
export function gradePosition(grade: number, [lo, hi]: [number, number]): number {
  return Math.max(0, Math.min(100, ((grade - lo) / (hi - lo)) * 100));
}

/** Per tekst de laagste laag waar hij geen andere raakt; width is de breedte van een blad in procenten */
export function stackLevels(positions: number[], width: number): number[] {
  const placed: { x: number; level: number }[] = [];
  return positions.map((x) => {
    let level = 0;
    while (placed.some(p => p.level === level && Math.abs(p.x - x) < width)) level++;
    placed.push({ x, level });
    return level;
  });
}

/** Wat er op een klein blad past: het nummer van "Tekst 12", anders de voorletters */
export function shortName(name: string): string {
  return name.match(/\d+$/)?.[0].slice(-3)
    ?? name.split(/\s+/).filter(Boolean).map(w => w[0]).join("").slice(0, 2).toUpperCase();
}
