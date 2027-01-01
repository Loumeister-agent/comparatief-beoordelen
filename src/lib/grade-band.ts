// De bandbreedte die de docent kiest: de zwakste tekst krijgt het laagste cijfer, de sterkste het hoogste.
import type { GradeBand } from "@/lib/db";
import { formatGrade } from "@/lib/utils";

/**
 * De bandbreedte als gewone cijferinstelling, zodat vaste cijfers, de veeg en de grens er vanzelf mee rekenen.
 * thetas liggen rond 0, zoals calculateBradleyTerry ze geeft. Staan alle teksten gelijk, dan krijgt iedereen het midden.
 */
export function bandGrading(thetas: number[], sigma: number, { low, high }: GradeBand) {
  const weakest = Math.min(...thetas);
  const width = Math.max(...thetas) - weakest;
  const slope = width > 1e-6 ? (high - low) / width : 0;
  return { base: slope ? low - slope * weakest : (low + high) / 2, scale: slope * sigma, min: low, max: high };
}

/** Hoe de cijfers tot stand komen, voor achter "De cijfers vergelijken teksten met elkaar:" */
export const gradeMeaning = ({ base, band }: { base: number; band?: GradeBand }) => band
  ? `de zwakste tekst krijgt een ${formatGrade(band.low)} en de sterkste een ${formatGrade(band.high)}`
  : `de gemiddelde tekst krijgt een ${formatGrade(base)}`;
