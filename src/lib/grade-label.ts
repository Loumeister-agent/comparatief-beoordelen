// Het label volgt uit het getoonde cijfer, zodat hetzelfde cijfer nooit twee labels krijgt.

/** Zoveel standaardafwijkingen van het gemiddelde liggen bij een normale verdeling de beste en de zwakste 10% */
const OUTER = 1.28;
/** Liggen alle cijfers vlak bij elkaar, dan is een verschil van een tiende nog geen topgroep */
const MIN_SPREAD = 0.5;

/** Labels bij alle getoonde cijfers van een opdracht, in dezelfde volgorde */
export function gradeLabels(grades: number[]): string[] {
  const mean = grades.reduce((a, b) => a + b, 0) / grades.length;
  const spread = Math.sqrt(grades.reduce((s, g) => s + (g - mean) ** 2, 0) / grades.length);
  const shownMean = Math.round(mean * 10) / 10; // zoals op de cijferlijn
  const outer = OUTER * Math.max(spread, MIN_SPREAD);
  return grades.map((g) => {
    if (g >= shownMean + outer) return "Topgroep";
    if (g > shownMean) return "Bovengemiddeld";
    if (g > shownMean - outer) return "Gemiddeld";
    return "Ondergemiddeld";
  });
}
