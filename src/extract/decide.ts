import type { ExtractedJob } from './extractJob';

export type Decision =
  | { phase: 'result'; text: string }
  | { phase: 'paste'; notice: string }
  | { phase: 'notjob' };

export const NO_JD_NOTICE =
  'No job description found on this page. Paste it below — or select the JD text on the page and click the icon again.';

/**
 * What the popup shows after reading the tab.
 *  - A selection (> minSelectionLength) is always analysed, on any site.
 *  - A job page (allow-listed site or JobPosting data) with a description is analysed.
 *  - Any other page is not analysed: the popup asks (Paste JD / Analyze this page anyway).
 *  - `force` = the user clicked "Analyze this page anyway".
 */
export function decide(
  job: ExtractedJob | undefined,
  opts: { minDescriptionLength: number; error?: string; force?: boolean },
): Decision {
  if (opts.error && !job) return { phase: 'paste', notice: opts.error };
  if (!job) return { phase: 'paste', notice: NO_JD_NOTICE };
  if (!job.usedSelection && !job.isJobPage && !opts.force) return { phase: 'notjob' };
  if (job.description.length >= opts.minDescriptionLength) return { phase: 'result', text: job.description };
  return { phase: 'paste', notice: opts.error ?? NO_JD_NOTICE };
}
