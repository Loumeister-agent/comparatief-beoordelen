// Het label volgt uit het getoonde cijfer, zodat hetzelfde cijfer nooit twee labels krijgt.

import { LABEL_MIN_SPREAD, LABEL_OUTER_SD } from "@/lib/constants";

/** Labels bij alle getoonde cijfers van een opdracht, in dezelfde volgorde */
export function gradeLabels(grades: number[]): string[] {
  const mean = grades.reduce((a, b) => a + b, 0) / grades.length;
  const spread = Math.sqrt(grades.reduce((s, g) => s + (g - mean) ** 2, 0) / grades.length);
  const shownMean = Number(mean.toFixed(1)); // zoals op de cijferlijn
  const outer = LABEL_OUTER_SD * Math.max(spread, LABEL_MIN_SPREAD);
  return grades.map((g) => {
    if (g >= shownMean + outer) return "Topgroep";
    if (g > shownMean) return "Bovengemiddeld";
    if (g > shownMean - outer) return "Gemiddeld";
    return "Ondergemiddeld";
  });
}
