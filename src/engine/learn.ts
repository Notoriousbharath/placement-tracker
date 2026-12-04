import type { Importance, LearnItem, Requirement } from './types';

/** "What to learn" for one job: missing required → missing preferred → partial required → partial preferred. */
export function buildLearnList(reqs: Requirement[]): LearnItem[] {
  const order = (r: Requirement) =>
    (r.status === 'missing' ? 0 : 2) + (r.importance === 'required' ? 0 : 1);
  return reqs
    .filter((r) => r.status !== 'have')
    .sort((a, b) => order(a) - order(b) || a.firstIndex - b.firstIndex)
    .map((r) => ({ key: r.key, name: r.name, importance: r.importance, status: r.status, tip: r.tip }));
}

export interface MissingSkillRef {
  key: string;
  name: string;
  importance: Importance;
  tip: string;
}

export interface JobForRanking {
  status: string;
  missing: MissingSkillRef[];
}

export interface LearnRank {
  key: string;
  name: string;
  points: number;
  jobs: number;
  requiredIn: number;
  preferredIn: number;
  tip: string;
}

/**
 * Rank skills missing most often across saved jobs: required = 2 points, preferred = 1.
 * Rejected jobs are ignored.
 */
export function rankLearnNext(jobs: JobForRanking[]): LearnRank[] {
  const map = new Map<string, LearnRank>();
  for (const job of jobs) {
    if (job.status === 'Rejected') continue;
    for (const m of job.missing) {
      const cur =
        map.get(m.key) ?? { key: m.key, name: m.name, points: 0, jobs: 0, requiredIn: 0, preferredIn: 0, tip: m.tip };
      cur.points += m.importance === 'required' ? 2 : 1;
      cur.jobs += 1;
      if (m.importance === 'required') cur.requiredIn += 1;
      else cur.preferredIn += 1;
      map.set(m.key, cur);
    }
  }
  return [...map.values()].sort((a, b) => b.points - a.points || b.jobs - a.jobs || a.name.localeCompare(b.name));
}
