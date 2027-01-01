// src/lib/rater-analysis.ts
// Rater consistency metrics and disagreement analysis for team judgement mode.

import { Judgement, Text } from './db';
import { getEffectiveJudgements, getOwnJudgements } from './effective-judgements';
import { pairKey } from './utils';

/** Per-rater summary statistics */
export interface RaterStats {
  raterId: string;
  raterName: string;
  judgementCount: number;
  tieRate: number;          // fraction of EQUAL judgements
  modelAgreement: number;   // fraction that agree with BT predicted winner
  infit?: number;           // infit mean-square (1.0 = perfect fit); undefined if <10 judgements
  infitLabel?: string;      // "Consistent" / "Inconsistent patroon" / "Mogelijk onzorgvuldig"
}

/** A pair where raters explicitly disagree */
export interface Disagreement {
  textAId: number;
  textBId: number;
  textAName: string;
  textBName: string;
  /** comments: waarom, per tekst; een oude algemene opmerking heeft geen tekst */
  raterVotes: { raterId?: string; raterName: string; winner: 'A' | 'B' | 'EQUAL'; comments: { textName?: string; text: string }[] }[];
  disagreementCount: number; // number of conflicting decisive votes
  finalWinner?: 'A' | 'B' | 'EQUAL'; // eindoordeel; ontbreekt zolang het paar niet besproken is
}

/** Naam van de gekozen tekst, of "Gelijkwaardig" */
export const choiceName = (d: Disagreement, winner: 'A' | 'B' | 'EQUAL') =>
  winner === 'A' ? d.textAName : winner === 'B' ? d.textBName : 'Gelijkwaardig';

// A en B zijn hier die van het oordeel zelf, dus vóór het omdraaien naar de volgorde van het eerste oordeel
function commentsOf(j: Judgement, names: Map<number, string>) {
  const { commentA, commentB, comment } = j;
  if (!commentA && !commentB) return comment ? [{ text: comment }] : [];
  return [[j.textAId, commentA], [j.textBId, commentB]]
    .flatMap(([id, text]) => text ? [{ textName: names.get(id as number) || 'Onbekend', text: text as string }] : [])
    .sort((a, b) => a.textName.localeCompare(b.textName, 'nl', { numeric: true }));
}

/** Full rater analysis result */
export interface RaterAnalysis {
  raterStats: RaterStats[];
  disagreements: Disagreement[];
  uniqueRaterCount: number;
}

/**
 * Paren waarover beoordelaars verschillend kozen, ook als er al een eindoordeel is.
 *
 * @param all Alle oordelen, ongefilterd
 */
export function findDisagreements(all: Judgement[], texts: Text[]): Disagreement[] {
  const textNameMap = new Map(texts.map(t => [t.id!, t.anonymizedName]));
  const finals = new Map(getEffectiveJudgements(all.filter(j => j.isFinal)).map(j => [pairKey(j.textAId, j.textBId), j]));
  const disagreements: Disagreement[] = [];

  // Group judgements by pair
  const byPair = new Map<string, Judgement[]>();
  for (const j of getOwnJudgements(all)) {
    const pk = pairKey(j.textAId, j.textBId);
    if (!byPair.has(pk)) byPair.set(pk, []);
    byPair.get(pk)!.push(j);
  }

  for (const [pk, pairJudgements] of byPair) {
    // Welke tekst links of A was, verschilt per beoordelaar: druk elke keuze uit in de volgorde van het eerste oordeel
    const first = pairJudgements[0];
    const winnerOf = (j: Judgement) =>
      j.textAId === first.textAId || j.winner === 'EQUAL' ? j.winner : j.winner === 'A' ? 'B' : 'A';
    const votes = pairJudgements.map(j => ({ ...j, winner: winnerOf(j) }));
    const final = finals.get(pk);

    // Collect decisive votes (A or B, not EQUAL)
    const decisiveVotes = votes.filter(j => j.winner !== 'EQUAL');
    const hasA = decisiveVotes.some(j => j.winner === 'A');
    const hasB = decisiveVotes.some(j => j.winner === 'B');

    // Met een eindoordeel blijft het paar staan, ook als iemand zijn keuze later aanpast: anders is het niet meer te wijzigen
    if (final || (hasA && hasB)) {
      const raterVotes = votes.map(j => ({
        raterId: j.raterId,
        raterName: j.raterName || j.raterId || 'unknown',
        winner: j.winner,
        comments: commentsOf(j, textNameMap),
      }));

      // Count the number of conflicting decisive votes
      const aCount = decisiveVotes.filter(j => j.winner === 'A').length;
      const bCount = decisiveVotes.filter(j => j.winner === 'B').length;

      disagreements.push({
        textAId: first.textAId,
        textBId: first.textBId,
        textAName: textNameMap.get(first.textAId) || 'Onbekend',
        textBName: textNameMap.get(first.textBId) || 'Onbekend',
        raterVotes,
        disagreementCount: Math.min(aCount, bCount),
        finalWinner: final ? winnerOf(final) : undefined,
      });
    }
  }

  // Sort disagreements by count (most contested first)
  disagreements.sort((a, b) => b.disagreementCount - a.disagreementCount);

  return disagreements;
}

/**
 * Compute per-rater statistics and disagreement analysis.
 *
 * @param all Per beoordelaar het nieuwste oordeel (getOwnJudgements), plus eindoordelen; die tellen niet als keuze van een beoordelaar
 * @param texts All texts for the assignment
 * @param btPredictions Map from textId -> theta (BT model fit)
 */
export function analyzeRaters(
  all: Judgement[],
  texts: Text[],
  btPredictions: Map<number, number>,
): RaterAnalysis {
  const judgements = all.filter(j => !j.isFinal);

  // Group judgements by raterId
  const byRater = new Map<string, Judgement[]>();
  for (const j of judgements) {
    const rid = j.raterId ?? 'unknown';
    if (!byRater.has(rid)) byRater.set(rid, []);
    byRater.get(rid)!.push(j);
  }

  // Per-rater stats
  const raterStats: RaterStats[] = [];
  for (const [rid, raterJudgements] of byRater) {
    const total = raterJudgements.length;
    const ties = raterJudgements.filter(j => j.winner === 'EQUAL').length;
    const tieRate = total > 0 ? ties / total : 0;

    // Model agreement: compare rater's choice with BT predicted winner
    let agreements = 0;
    let decisive = 0;
    for (const j of raterJudgements) {
      if (j.winner === 'EQUAL') continue;
      decisive++;
      const thetaA = btPredictions.get(j.textAId) ?? 0;
      const thetaB = btPredictions.get(j.textBId) ?? 0;
      const btWinner = thetaA > thetaB ? 'A' : thetaB > thetaA ? 'B' : 'EQUAL';
      if (btWinner === j.winner) agreements++;
    }
    const modelAgreement = decisive > 0 ? agreements / decisive : 1;

    // PLAN-12: Judge infit mean-square
    // infit_j = Σ(observed - expected)² / Σ var_ij
    // Only meaningful with ≥10 judgements
    let infit: number | undefined;
    let infitLabel: string | undefined;
    if (total >= 10) {
      let infitNum = 0;
      let infitDen = 0;
      for (const j of raterJudgements) {
        const thetaA = btPredictions.get(j.textAId) ?? 0;
        const thetaB = btPredictions.get(j.textBId) ?? 0;
        const pAB = 1 / (1 + Math.exp(thetaB - thetaA)); // P(A wins)
        const v = pAB * (1 - pAB);
        const obs = j.winner === 'A' ? 1 : j.winner === 'B' ? 0 : 0.5;
        const r2 = (obs - pAB) ** 2;
        infitNum += r2;
        infitDen += v;
      }
      infit = infitDen > 0 ? infitNum / infitDen : 1.0;
      infitLabel = infit > 1.5
        ? 'Mogelijk onzorgvuldig'
        : infit > 1.2
          ? 'Inconsistent patroon'
          : 'Consistent';
    }

    // Determine display name
    const sampleJ = raterJudgements[0];
    const name = sampleJ?.raterName || rid;

    raterStats.push({
      raterId: rid,
      raterName: name,
      judgementCount: total,
      tieRate,
      modelAgreement,
      infit,
      infitLabel,
    });
  }

  // Sort raters by judgement count (descending)
  raterStats.sort((a, b) => b.judgementCount - a.judgementCount);

  return {
    raterStats,
    disagreements: findDisagreements(all, texts),
    uniqueRaterCount: byRater.size,
  };
}

/**
 * Count unique raters from a list of judgements (quick helper for Dashboard).
 */
export function countUniqueRaters(judgements: Judgement[]): number {
  const raters = new Set<string>();
  for (const j of judgements) {
    raters.add(j.raterId ?? 'unknown');
  }
  return raters.size;
}
