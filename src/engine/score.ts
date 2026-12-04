import type { AnalysisWarning, MatchStatus, Requirement, Verdict } from './types';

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

/** Below this share of the required minimum years, the job is "Not yet" regardless of skills. */
export const EXPERIENCE_GAP_RATIO = 0.6;
/** Score cap when there is an experience gap (keeps it under the "Almost there" threshold). */
export const EXPERIENCE_GAP_SCORE_CAP = 49;
/** Titles that signal a senior role, and the years below which we warn. */
export const SENIOR_TITLE = /\b(staff|principal|lead|architect|senior\s+manager)\b/i;
export const SENIORITY_MIN_YEARS = 6;

export function hasExperienceGap(userYears: number, requiredMin: number | null): boolean {
  return requiredMin !== null && requiredMin > 0 && userYears < EXPERIENCE_GAP_RATIO * requiredMin;
}

/**
 * Apply the experience-gap cap and collect warnings. The 85/15 formula is unchanged; this only
 * caps the result when the user has less than 60% of the required minimum years.
 */
export function applyGuards(
  score: number,
  userYears: number,
  requiredMin: number | null,
  title = '',
): { score: number; verdict: Verdict; warnings: AnalysisWarning[] } {
  const warnings: AnalysisWarning[] = [];
  let capped = score;
  if (hasExperienceGap(userYears, requiredMin)) {
    capped = Math.min(score, EXPERIENCE_GAP_SCORE_CAP);
    warnings.push({ kind: 'experience-gap', message: `Experience gap: needs ${requiredMin}+ yrs, you have ${userYears}` });
  }
  const senior = SENIOR_TITLE.exec(title);
  if (senior && userYears < SENIORITY_MIN_YEARS) {
    const level = senior[1].replace(/\s+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    warnings.push({ kind: 'seniority', message: `Seniority mismatch: ${level}-level role, you have ${userYears} yrs` });
  }
  return { score: capped, verdict: verdictFor(capped), warnings };
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  ready: 'Ready - apply',
  almost: 'Almost there',
  notyet: 'Not yet - upskill first',
};
