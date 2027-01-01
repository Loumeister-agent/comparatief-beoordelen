// src/lib/anchor-grading.ts
// PLAN-6: Anchor-based grading — kalibreer cijfers op basis van ijkpunten
//
// Normaal: grade = base + scale * z (normreferentie — gemiddelde = basiscijfer)
// Met ijkpunten: grade = a + b * theta, gefit door de anchors
//   1 anchor: verschuif het centrum, houd dezelfde spreiding
//   2+ anchors: kleinste-kwadraten fit

import type { Anchor } from "@/lib/db";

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
  grading: { scale: number; sigma: number; min: number; max: number },
): AnchoredGradeResult[] | null {
  const fit = fitAnchors(results, anchors, grading);
  if (!fit) return null;

  // Bereken geijkt cijfer voor elke tekst
  return results.map((r) => {
    const raw = fit.a + fit.b * r.theta;
    const clamped = Math.max(grading.min, Math.min(grading.max, Math.round(raw * 10) / 10));
    return { textId: r.textId, anchoredGrade: clamped };
  });
}

/**
 * Gaan vaste cijfers tegen de rangorde in? Dan een paar teksten waarbij de lagere het hogere cijfer kreeg.
 * reversed: alle geijkte cijfers staan daardoor omgekeerd.
 */
export function findAnchorConflict<T extends { textId?: number; rank: number; theta: number }>(
  results: T[],
  anchors: Anchor[],
): { better: T; worse: T; reversed: boolean } | null {
  const fixed = anchors
    .flatMap((a) => results.filter((r) => r.textId === a.textId).map((r) => ({ r, grade: a.grade })))
    .sort((x, y) => x.r.rank - y.r.rank);
  for (const [i, x] of fixed.entries()) {
    const y = fixed.slice(i + 1).find((o) => o.r.rank > x.r.rank && o.grade > x.grade);
    if (!y) continue;
    const fit = fitAnchors(results.map((r) => ({ textId: r.textId!, theta: r.theta })), anchors, { scale: 1, sigma: 1 });
    return { better: x.r, worse: y.r, reversed: fit!.b < 0 };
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
): { sameRank: boolean } | null {
  const fixed = results.filter((r) => anchors.some((a) => a.textId === r.textId));
  if (fixed.length < 2) return null;
  const fit = fitAnchors(results.map((r) => ({ textId: r.textId!, theta: r.theta })), anchors, { scale: 1, sigma: 1 });
  return Math.abs(fit!.b) < 1e-9 ? { sameRank: new Set(fixed.map((r) => r.rank)).size === 1 } : null;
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
export function previewAnchor(results: { textId?: number; theta: number }[], anchors: Anchor[], next: Anchor, grading: { scale: number; sigma: number; min: number; max: number }) {
  const all = results.map((r) => ({ textId: r.textId!, theta: r.theta }));
  const after = [...anchors.filter((a) => a.textId !== next.textId), next];
  const grades = calculateAnchoredGrades(all, after, grading)?.map((r) => r.anchoredGrade);
  if (!grades?.length) return null;
  const change = gradeSlope(results, after, grading) / gradeSlope(results, anchors, grading);
  const reversed = fitAnchors(all, after, grading)!.b < 0;
  return { low: Math.min(...grades), high: Math.max(...grades), stretched: reversed || change > 1.5 || change < 1 / 1.5 };
}

/** Hoeveel cijfer één punt op de schaal is; daarmee wordt een standaardfout een afstand in cijfers */
export const gradeSlope = (results: { textId?: number; theta: number }[], anchors: Anchor[], grading: { scale: number; sigma: number }) =>
  Math.abs(fitAnchors(results.map((r) => ({ textId: r.textId!, theta: r.theta })), anchors, grading)?.b ?? grading.scale / grading.sigma);
