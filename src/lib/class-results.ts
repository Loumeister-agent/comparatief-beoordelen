// De uitslag van één opdracht: plek op de schaal en cijfer per tekst. Gedeeld door de resultaten en het vergelijken van klassen,
// zodat een leerling overal hetzelfde cijfer heeft.
import { calculateAnchoredGrades } from "@/lib/anchor-grading";
import { calculateBradleyTerry } from "@/lib/bradley-terry";
import type { Assignment, AssignmentMeta, GradeBand, Judgement, Text } from "@/lib/db";
import { getEffectiveJudgements } from "@/lib/effective-judgements";
import { enoughForGrade } from "@/lib/enough-for-grade";
import { bandGrading } from "@/lib/grade-band";
import { perTextOf } from "@/lib/per-text";
import { countPerText, getCountedJudgements } from "@/lib/reliability-status";
import { roundTo } from "@/lib/utils";

export interface GradingConfig {
  base: number;
  scale: number;
  sigma: number;
  min: number;
  max: number;
  rounding: 0.1 | 0.5 | 1;
  band?: GradeBand; // zoals hij telt: afgerond
  chosenBand?: GradeBand; // zoals gekozen, zodat anders afronden hem niet verandert
}

export function gradeClass(assignment: Assignment, texts: Text[], allJudgements: Judgement[], meta?: AssignmentMeta) {
  const base = {
    base: meta?.gradeBase ?? 7,
    scale: meta?.gradeScale ?? 1.2,
    min: meta?.gradeMin ?? 1,
    max: meta?.gradeMax ?? 10,
  };
  const rounding = meta?.gradeRounding ?? 0.1;
  const roundGrade = (g: number) => roundTo(g, rounding);
  const chosenBand = meta?.gradeBand;
  const band = chosenBand && { low: roundGrade(chosenBand.low), high: roundGrade(chosenBand.high) };
  const anchors = (meta?.anchors ?? []).filter(a => texts.some(t => t.id === a.textId)); // niet van een verwijderde leerling

  const counted = getCountedJudgements(allJudgements);
  const counts = countPerText(texts, counted);
  // Een tekst die nog te weinig is vergeleken telt niet mee: die zou een cijfer uit het niets krijgen en dat van anderen verschuiven
  const { placed, left } = enoughForGrade(texts, counted, perTextOf(assignment, texts.length));
  const placedIds = new Set(placed.map(t => t.id!));
  const between = getEffectiveJudgements(allJudgements).filter(j => placedIds.has(j.textAId) && placedIds.has(j.textBId));
  let bt = calculateBradleyTerry(placed, between, 0.1, base);

  const thetas = bt.map(r => r.theta);
  const meanTheta = thetas.reduce((a, b) => a + b, 0) / thetas.length;
  const variance = thetas.reduce((s, t) => s + (t - meanTheta) ** 2, 0) / Math.max(thetas.length, 1);
  const sigma = Math.sqrt(Math.max(variance, 1e-12));
  const grading: GradingConfig = { ...base, ...(band && bandGrading(thetas, sigma, band)), sigma, rounding, band, chosenBand };
  if (band) {
    const { base, scale, min, max } = grading;
    bt = bt.map(r => ({ ...r, grade: Math.max(min, Math.min(max, roundTo(base + (scale / sigma) * r.theta, 0.1))) }));
  }

  const anchored = calculateAnchoredGrades(bt.map(r => ({ textId: r.textId, theta: r.theta })), anchors, grading);
  const anchoredMap = new Map(anchored?.map(r => [r.textId, r.anchoredGrade]) ?? []);
  // Het cijfer dat telt: geijkt als er vaste cijfers zijn
  const shown = bt.map(r => roundGrade(anchoredMap.get(r.textId) ?? r.grade));
  return { counts, placed, left, between, bt, anchors, grading, anchoredMap, roundGrade, shown };
}

export type GradedClass = ReturnType<typeof gradeClass>;
