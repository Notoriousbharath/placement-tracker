import type { MissingSkillRef } from '../engine/learn';
import type { Verdict } from '../engine/types';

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
  engineVersion: number;
}
