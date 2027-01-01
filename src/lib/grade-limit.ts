// Hulp bij de grens voldoende/onvoldoende: welke twee teksten de docent naast elkaar leest. Rekent niet aan cijfers.
import { type ExportData, hasResult } from "@/lib/export";
import { average, GRADES_FROM } from "@/lib/per-text";

export const DEFAULT_LIMIT = 5.5;

/** Alleen met cijfers die ergens op rusten: gemiddeld minstens 10 vergelijkingen per tekst, ook bij oudere opdrachten */
export const canSetLimit = (results: ExportData[]) =>
  results.filter(hasResult).length > 1 && !results.some((r) => r.place) && average(results.map((r) => r.judgementCount)) >= GRADES_FROM;

export interface GradedText {
  textId: number;
  grade: number; // zoals de docent het ziet: geijkt en afgerond
  exact: number; // vóór het afronden: op hele cijfers staat elke 5 en 6 even ver van 5,5
  error: number; // één standaardfout in cijfers
}

/**
 * Het volgende paar van laag naar hoog: eerst de dichtstbijzijnde tekst aan elke kant van de grens, daarna alleen nog
 * teksten die door de onzekerheid ook aan de andere kant kunnen horen. null als je die allemaal hebt gezien.
 */
export function nextAtLimit(texts: GradedText[], limit: number, seen: number[]): [number, number] | null {
  const away = (t: GradedText) => Math.abs(t.exact - limit);
  const near = [...texts].sort((a, b) => away(a) - away(b));
  const open = near.filter((t) => !seen.includes(t.textId) && (seen.length === 0 || away(t) <= t.error));
  const first = open[0];
  if (!first) return null;
  const across = (t: GradedText) => (t.grade < limit) !== (first.grade < limit);
  // Aan de andere kant niets nieuws meer: dan de dichtstbijzijnde daar, en staat er niemand, dan de volgende aan deze kant
  const second = open.find(across) ?? near.find(across) ?? open[1] ?? near.find((t) => t !== first);
  return second ? (first.exact <= second.exact ? [first.textId, second.textId] : [second.textId, first.textId]) : null;
}
