// src/lib/anchor-grading.ts
// PLAN-6: Anchor-based grading — kalibreer cijfers op basis van ijkpunten
//
// Normaal: grade = base + scale * z (normreferentie — gemiddelde = basiscijfer)
// Met ijkpunten: grade = a + b * theta, gefit door de anchors
//   1 anchor: verschuif het centrum, houd dezelfde spreiding
//   2+ anchors: kleinste-kwadraten fit
// Koos de docent ook een laagste en hoogste cijfer, dan loopt de lijn met een knik door die twee en elk vast cijfer

import type { Anchor, GradeBand } from "@/lib/db";
import { TIE_TOLERANCE } from "@/lib/bradley-terry";
import { formatGrade, roundTo } from "@/lib/utils";

type Placed = { textId?: number; theta: number }[];

export interface AnchoredGradeResult {
  textId: number;
  anchoredGrade: number;
}

/**
 * Bereken geijkte cijfers op basis van theta-waarden en ijkpunten.
 *
 * @param results  Array met textId en theta (uit BT-fit)
 * @param anchors  Ijkpunten: [{textId, grade}]
 * @param grading  Huidige cijferinstellingen (scale, sigma, min, max)
 * @returns        Geijkte cijfers per tekst, of null als er geen anchors zijn
 */
export function calculateAnchoredGrades(
  results: { textId: number; theta: number }[],
  anchors: Anchor[],
  grading: { scale: number; sigma: number; min: number; max: number; band?: GradeBand },
): AnchoredGradeResult[] | null {
  if (!anchors?.some((a) => results.some((r) => r.textId === a.textId))) return null;
  const curve = gradeCurve(results, anchors, grading);
  // Met een bandbreedte blijft alles vanzelf binnen de grenzen, of binnen het vaste cijfer dat erbuiten ligt
  const [min, max] = grading.band ? [1, 10] : [grading.min, grading.max];

  // Bereken geijkt cijfer voor elke tekst
  return results.map((r) => {
    const clamped = Math.max(min, Math.min(max, Math.round(curve(r.theta) * 10) / 10));
    return { textId: r.textId, anchoredGrade: clamped };
  });
}

/** Het cijfer (niet afgerond of afgekapt) bij elke plek op de schaal, ook tussen en net buiten de teksten */
export function gradeCurve(results: Placed, anchors: Anchor[], grading: { base?: number; scale: number; sigma: number; band?: GradeBand }): (theta: number) => number {
  const fixed = anchors.flatMap((a) => results.filter((r) => r.textId === a.textId).map((r) => ({ theta: r.theta, grade: a.grade })));
  if (grading.band && fixed.length > 0) return bandCurve(results.map((r) => r.theta), fixed, grading.band);
  const fit = fitAnchors(results.map((r) => ({ textId: r.textId!, theta: r.theta })), anchors, grading);
  if (fit) return (theta) => fit.a + fit.b * theta;
  const mean = results.reduce((sum, r) => sum + r.theta, 0) / results.length;
  return (theta) => (grading.base ?? 7) + (grading.scale / grading.sigma) * (theta - mean);
}

/**
 * Van de zwakste tekst (laagste cijfer) via elk vast cijfer naar de sterkste (hoogste cijfer). Eén rechte lijn zou
 * buiten de grenzen schieten; afkappen gaf dan soms de halve klas hetzelfde cijfer.
 */
function bandCurve(thetas: number[], fixed: { theta: number; grade: number }[], band: GradeBand): (theta: number) => number {
  // Gaan vaste cijfers tegen de rangorde in, dan het midden ertussen: een betere tekst krijgt nooit een lager cijfer
  const knots = fixed.map(({ theta }) => ({
    theta,
    grade: (Math.max(...fixed.filter((f) => f.theta <= theta + TIE_TOLERANCE).map((f) => f.grade))
      + Math.min(...fixed.filter((f) => f.theta >= theta - TIE_TOLERANCE).map((f) => f.grade))) / 2,
  })).sort((a, b) => a.theta - b.theta).filter((k, i, all) => i === 0 || k.theta - all[i - 1].theta > TIE_TOLERANCE);
  const [weakest, strongest] = [Math.min(...thetas), Math.max(...thetas)];
  const [first, last] = [knots[0], knots[knots.length - 1]];
  // Ligt een vast cijfer buiten de bandbreedte, dan schuift dat uiteinde mee
  if (first.theta - weakest > TIE_TOLERANCE) knots.unshift({ theta: weakest, grade: Math.min(band.low, first.grade) });
  if (strongest - last.theta > TIE_TOLERANCE) knots.push({ theta: strongest, grade: Math.max(band.high, last.grade) });
  if (knots.length === 1) return () => first.grade;
  return (place) => {
    const theta = Math.min(knots[knots.length - 1].theta, Math.max(knots[0].theta, place)); // voorbij de uiteinden vlak
    const i = Math.max(1, knots.findIndex((k) => k.theta >= theta));
    const [from, to] = [knots[i - 1], knots[i]];
    const grade = from.grade + ((to.grade - from.grade) * (theta - from.theta)) / (to.theta - from.theta);
    return Math.round(grade * 1e9) / 1e9; // rekenruis rond 8,65 zou een betere tekst een tiende lager zetten
  };
}

/**
 * Eén standaardfout, omgerekend naar cijfers op die plek van de lijn. Op een vlak stuk telt de helling van de hele lijn:
 * dat vaste cijfers daar geen verschil overlaten, maakt de tekst niet zekerder.
 */
export function gradeError(curve: (theta: number) => number, r: { theta: number; standardError: number }, results: Placed): number {
  const thetas = results.map((x) => x.theta);
  const [weakest, strongest] = [Math.min(...thetas), Math.max(...thetas)];
  const here = Math.abs(curve(r.theta + r.standardError) - curve(r.theta - r.standardError)) / 2;
  if (strongest - weakest <= TIE_TOLERANCE) return here;
  return Math.max(here, (Math.abs(curve(strongest) - curve(weakest)) / (strongest - weakest)) * r.standardError);
}

/**
 * Zin voor als vaste cijfers teksten die verschillen toch hetzelfde laagste of hoogste cijfer geven; anders leeg.
 * where: waar de docent het laagste en hoogste cijfer aanpast, als dat niet op dit scherm is
 */
export function sameGradeNote(results: Placed, anchors: Anchor[], grading: { scale: number; sigma: number; min: number; max: number; band?: GradeBand; rounding?: number }, where = ""): string {
  const all = results.map((r) => ({ textId: r.textId!, theta: r.theta }));
  const grades = calculateAnchoredGrades(all, anchors, grading)?.map((r) => r.anchoredGrade);
  if (!grades) return "";
  const high = Math.max(...grades);
  const rounded = (g: number) => roundTo(g, grading.rounding ?? 0.1);
  // Helpt een ruimere grens echt? Niet als de sterkste of zwakste tekst zelf vaststaat
  const helps = (band: GradeBand, same: number[]) => {
    const curve = gradeCurve(results, anchors, { ...grading, band });
    return curve(Math.max(...same)) - curve(Math.min(...same)) >= 0.1;
  };
  return [...new Set([Math.min(...grades), high])].map((end) => {
    const same = all.filter((_, i) => grades[i] === end).map((r) => r.theta);
    if (Math.max(...same) - Math.min(...same) <= TIE_TOLERANCE) return "";
    const wider = !grading.band ? ""
      : end === high && helps({ ...grading.band, high: 10 }, same) ? ` Kies${where} een hoger hoogste cijfer, dan blijft er verschil.`
      : end !== high && helps({ ...grading.band, low: 1 }, same) ? ` Kies${where} een lager laagste cijfer, dan blijft er verschil.` : "";
    return ` ${grades.filter((g) => rounded(g) === rounded(end)).length} teksten krijgen een ${formatGrade(rounded(end))}.${wider}`;
  }).join("");
}

/**
 * Gaan vaste cijfers tegen de rangorde in? Dan een paar teksten waarbij de lagere het hogere cijfer kreeg.
 * reversed: alle geijkte cijfers staan daardoor omgekeerd.
 */
export function findAnchorConflict<T extends { textId?: number; rank: number; theta: number }>(
  results: T[],
  anchors: Anchor[],
  band?: GradeBand,
): { better: T; worse: T; reversed: boolean } | null {
  const fixed = anchors
    .flatMap((a) => results.filter((r) => r.textId === a.textId).map((r) => ({ r, grade: a.grade })))
    .sort((x, y) => x.r.rank - y.r.rank);
  for (const [i, x] of fixed.entries()) {
    const y = fixed.slice(i + 1).find((o) => o.r.rank > x.r.rank && o.grade > x.grade);
    if (!y) continue;
    const fit = fitAnchors(results.map((r) => ({ textId: r.textId!, theta: r.theta })), anchors, { scale: 1, sigma: 1 });
    return { better: x.r, worse: y.r, reversed: !band && fit!.b < 0 };
  }
  return null;
}

/**
 * Laten de vaste cijfers geen verschil tussen hoger en lager zien, dan krijgt iedereen hetzelfde geijkte cijfer.
 * sameRank: de vastgezette teksten delen één plek in de rangorde.
 */
export function findFlatAnchors(
  results: { textId?: number; rank: number; theta: number }[],
  anchors: Anchor[],
  band?: GradeBand,
): { sameRank: boolean } | null {
  const fixed = results.filter((r) => anchors.some((a) => a.textId === r.textId));
  if (fixed.length < 2) return null;
  const sameRank = new Set(fixed.map((r) => r.rank)).size === 1;
  if (band) {
    const curve = gradeCurve(results, anchors, { scale: 1, sigma: 1, band });
    return new Set(results.map((r) => curve(r.theta))).size === 1 ? { sameRank } : null;
  }
  const fit = fitAnchors(results.map((r) => ({ textId: r.textId!, theta: r.theta })), anchors, { scale: 1, sigma: 1 });
  return Math.abs(fit!.b) < 1e-9 ? { sameRank } : null;
}

/** De lijn grade = a + b * theta door de ijkpunten, of null als er geen (geldige) ijkpunten zijn */
export function fitAnchors(
  results: { textId: number; theta: number }[],
  anchors: Anchor[],
  grading: { scale: number; sigma: number },
): { a: number; b: number } | null {
  if (!anchors || anchors.length === 0) return null;

  const thetaMap = new Map(results.map((r) => [r.textId, r.theta]));

  // Verzamel geldige anchors (textId moet bestaan in de resultaten)
  const validAnchors = anchors.filter((a) => thetaMap.has(a.textId));
  if (validAnchors.length === 0) return null;

  let a: number; // intercept
  let b: number; // slope

  if (validAnchors.length === 1) {
    // 1 anchor: verschuif het centrum, houd dezelfde spreiding
    // grade = anchor_grade + (scale/sigma) * (theta - anchor_theta)
    const anchor = validAnchors[0];
    const anchorTheta = thetaMap.get(anchor.textId)!;
    b = grading.sigma > 1e-12 ? grading.scale / grading.sigma : 0;
    a = anchor.grade - b * anchorTheta;
  } else {
    // 2+ anchors: kleinste-kwadraten fit grade = a + b * theta
    const n = validAnchors.length;
    let sumTheta = 0;
    let sumGrade = 0;
    for (const anc of validAnchors) {
      sumTheta += thetaMap.get(anc.textId)!;
      sumGrade += anc.grade;
    }
    const meanTheta = sumTheta / n;
    const meanGrade = sumGrade / n;

    let num = 0;
    let den = 0;
    for (const anc of validAnchors) {
      const t = thetaMap.get(anc.textId)!;
      num += (t - meanTheta) * (anc.grade - meanGrade);
      den += (t - meanTheta) ** 2;
    }

    b = den > 1e-12 ? num / den : 0;
    a = meanGrade - b * meanTheta;
  }

  return { a, b };
}

/** Laagste en hoogste cijfer na het vastzetten. stretched: de volgorde draait om, of de onderlinge verschillen worden veel groter of kleiner, zoals bij twee vaste cijfers vlak bij elkaar */
export function previewAnchor(results: { textId?: number; theta: number }[], anchors: Anchor[], next: Anchor, grading: { scale: number; sigma: number; min: number; max: number; band?: GradeBand }) {
  const all = results.map((r) => ({ textId: r.textId!, theta: r.theta }));
  const after = [...anchors.filter((a) => a.textId !== next.textId), next];
  const grades = calculateAnchoredGrades(all, after, grading)?.map((r) => r.anchoredGrade);
  if (!grades?.length) return null;
  const change = gradeSlope(results, after, grading) / gradeSlope(results, anchors, grading);
  const reversed = fitAnchors(all, after, grading)!.b < 0;
  return { low: Math.min(...grades), high: Math.max(...grades), stretched: !grading.band && (reversed || change > 1.5 || change < 1 / 1.5) };
}

/** Hoeveel cijfer één punt op de schaal is; daarmee wordt een standaardfout een afstand in cijfers */
const gradeSlope = (results: { textId?: number; theta: number }[], anchors: Anchor[], grading: { scale: number; sigma: number }) =>
  Math.abs(fitAnchors(results.map((r) => ({ textId: r.textId!, theta: r.theta })), anchors, grading)?.b ?? grading.scale / grading.sigma);
