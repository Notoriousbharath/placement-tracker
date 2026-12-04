import { useMemo, useState } from 'react';
import { rankLearnNext } from '../engine';
import type { SavedJob } from '../storage/types';

export default function LearnNext({ jobs }: { jobs: SavedJob[] }) {
  const ranked = useMemo(() => rankLearnNext(jobs), [jobs]);
  const [showAll, setShowAll] = useState(false);
  const max = ranked[0]?.points ?? 1;
  const list = showAll ? ranked : ranked.slice(0, 10);

  return (
    <aside className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-lg font-semibold">Learn these next</h2>
      <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
        Skills missing most often across your saved jobs (required = 2 pts, nice-to-have = 1, rejected jobs ignored).
      </p>
      {ranked.length === 0 ? (
        <p className="text-sm text-slate-500">Save a few jobs to see what to learn next.</p>
      ) : (
        <ol className="space-y-3">
          {list.map((r, i) => (
            <li key={r.key}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold">
                  {i + 1}. {r.name}
                </span>
                <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                  {r.jobs} job{r.jobs === 1 ? '' : 's'} · {r.points} pts
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                  style={{ width: `${(r.points / max) * 100}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{r.tip}</p>
            </li>
          ))}
        </ol>
      )}
      {ranked.length > 10 && (
        <button className="mt-3 text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show top 10' : `Show all ${ranked.length}`}
        </button>
      )}
    </aside>
  );
}
