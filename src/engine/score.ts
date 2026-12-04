import type { MatchStatus, Requirement, Verdict } from './types';

export const IMPORTANCE_WEIGHT = { required: 1, preferred: 0.4 } as const;
export const STATUS_CREDIT: Record<MatchStatus, number> = { have: 1, partial: 0.5, missing: 0 };
export const SKILL_SHARE = 0.85;
export const EXPERIENCE_SHARE = 0.15;

/** Weighted skill coverage, 0–1. Required = weight 1, preferred = 0.4; partial = half credit. */
export function skillCoverage(reqs: Requirement[]): number {
  let total = 0;
  let got = 0;
  for (const r of reqs) {
    const w = IMPORTANCE_WEIGHT[r.importance];
    total += w;
    got += w * STATUS_CREDIT[r.status];
  }
  return total === 0 ? 0 : got / total;
}

/** Score = 85% skill coverage + 15% experience fit, as a whole percentage. */
export function computeScore(coverage: number, expFit: number): number {
  return Math.round(100 * (SKILL_SHARE * coverage + EXPERIENCE_SHARE * expFit));
}

export function verdictFor(score: number): Verdict {
  if (score >= 75) return 'ready';
  if (score >= 50) return 'almost';
  return 'notyet';
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  ready: 'Ready - apply',
  almost: 'Almost there',
  notyet: 'Not yet - upskill first',
};
