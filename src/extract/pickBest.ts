import type { ExtractedJob } from './extractJob';

/** Selection wins (main frame first), otherwise the frame with the longest description. */
export function pickBest(frames: { job: ExtractedJob | undefined | null; main: boolean }[]): ExtractedJob | undefined {
  const valid = frames.filter((f): f is { job: ExtractedJob; main: boolean } => !!f.job);
  const main = valid.find((f) => f.main)?.job;
  const sel = valid.filter((f) => f.job.usedSelection).sort((a, b) => Number(b.main) - Number(a.main))[0]?.job;
  const pick = sel ?? valid.slice().sort((a, b) => b.job.description.length - a.job.description.length)[0]?.job;
  if (!pick) return undefined;
  // The top frame has the real tab URL/title; fill gaps from it.
  return {
    ...pick,
    url: main?.url ?? pick.url,
    title: pick.title || main?.title || '',
    company: pick.company || main?.company || '',
    pageInfo: pick.pageInfo || main?.pageInfo || '',
    // A job board can render the posting in a frame: any frame being a job page counts.
    isJobPage: valid.some((f) => f.job.isJobPage),
  };
}
