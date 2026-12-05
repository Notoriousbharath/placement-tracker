import type { MissingSkillRef } from '../engine/learn';
import type { FreshnessLabel, RiskLevel } from '../engine/safety';
import type { AnalysisWarning, Verdict } from '../engine/types';

export const JOB_STATUSES = ['Saved', 'Applied', 'Interview', 'Offer', 'Rejected'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export type JobSource = 'LinkedIn' | 'Naukri' | 'Other' | 'Pasted';

export interface SavedJob {
  id: string;
  /** Canonical URL (used to de-duplicate). Pasted JDs get a "pasted:<id>" pseudo-URL. */
  url: string;
  title: string;
  company: string;
  source: JobSource;
  status: JobStatus;
  /** The JD text is stored so every job can be re-scored when the profile changes. */
  description: string;
  savedAt: number;
  updatedAt: number;
  // Snapshot of the last analysis:
  score: number;
  verdict: Verdict;
  missing: MissingSkillRef[];
  experienceText: string | null;
  /** Experience-gap / seniority warnings from the last analysis. */
  warnings?: AnalysisWarning[];
  /** Page lines near the job header (posted age, applicants, "Reposted", expiry), for the safety check. */
  pageInfo?: string;
  /** Repost tracker: when this job (or a near-identical listing) was first seen. */
  repostFirstSeen?: number | null;
  /** Job Safety Check snapshot (not part of the match %). */
  safety?: SafetySnapshot;
  engineVersion: number;
}

export interface SafetySnapshot {
  level: RiskLevel;
  /** One-line reasons. */
  flags: string[];
  freshness: FreshnessLabel;
  /** e.g. "Posted 1 month ago · Over 100 applicants · Reposted" */
  freshnessText: string;
}
