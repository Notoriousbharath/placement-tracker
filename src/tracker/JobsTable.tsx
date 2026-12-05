import { useMemo, useState } from 'react';
import { Chip, FRESHNESS_TONE, SafetyBadge, StatusSelect, scoreTone } from '../components/ui';
import { FRESHNESS_LABEL } from '../engine/safety';
import { JOB_STATUSES, type JobStatus, type SavedJob } from '../storage/types';

type Sort = 'score-desc' | 'score-asc' | 'date-desc' | 'date-asc';

export default function JobsTable({
  jobs,
  onChange,
  showSafety = true,
}: {
  jobs: SavedJob[];
  onChange: (jobs: SavedJob[]) => void;
  showSafety?: boolean;
}) {
  const [filter, setFilter] = useState<JobStatus | 'All'>('All');
  const [sort, setSort] = useState<Sort>('date-desc');
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = jobs.filter(
      (j) =>
        (filter === 'All' || j.status === filter) &&
        (!q || `${j.title} ${j.company}`.toLowerCase().includes(q)),
    );
    const cmp: Record<Sort, (a: SavedJob, b: SavedJob) => number> = {
      'score-desc': (a, b) => b.score - a.score || b.savedAt - a.savedAt,
      'score-asc': (a, b) => a.score - b.score || b.savedAt - a.savedAt,
      'date-desc': (a, b) => b.savedAt - a.savedAt,
      'date-asc': (a, b) => a.savedAt - b.savedAt,
    };
    return [...list].sort(cmp[sort]);
  }, [jobs, filter, sort, query]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { All: jobs.length };
    for (const j of jobs) c[j.status] = (c[j.status] ?? 0) + 1;
    return c;
  }, [jobs]);

  const setStatus = (id: string, status: JobStatus) =>
    onChange(jobs.map((j) => (j.id === id ? { ...j, status, updatedAt: Date.now() } : j)));
  const remove = (j: SavedJob) => {
    if (confirm(`Delete "${j.title}"${j.company ? ` at ${j.company}` : ''}?`)) onChange(jobs.filter((x) => x.id !== j.id));
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
        <div className="flex flex-wrap gap-1">
          {(['All', ...JOB_STATUSES] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                filter === s
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {s} <span className="opacity-70">{counts[s] ?? 0}</span>
            </button>
          ))}
        </div>
        <input className="input ml-auto w-40 !py-1" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select
          className="input !py-1"
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          aria-label="Sort jobs"
        >
          <option value="date-desc">Newest first</option>
          <option value="date-asc">Oldest first</option>
          <option value="score-desc">Best match first</option>
          <option value="score-asc">Lowest match first</option>
        </select>
      </div>

      {rows.length === 0 ? (
        <div className="p-10 text-center text-sm text-slate-500">
          {jobs.length === 0
            ? 'No jobs yet. Open a job post on LinkedIn or Naukri, click the extension icon and hit "Save to tracker".'
            : 'No jobs match this filter.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="px-3 py-2">Match</th>
                <th className="px-3 py-2">Job</th>
                <th className="px-3 py-2">Source</th>
                <th className="px-3 py-2">Missing required</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Saved</th>
                <th className="px-3 py-2" aria-label="Delete" />
              </tr>
            </thead>
            <tbody>
              {rows.map((j) => {
                const req = j.missing.filter((m) => m.importance === 'required');
                const pref = j.missing.filter((m) => m.importance === 'preferred');
                return (
                  <tr key={j.id} className="border-b border-slate-100 align-top last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                    <td className="px-3 py-2.5">
                      <span className={`inline-block min-w-[3rem] rounded-md px-2 py-0.5 text-center font-bold ${scoreTone(j.score)}`}>
                        {j.score}%
                      </span>
                    </td>
                    <td className="max-w-[16rem] px-3 py-2.5">
                      {!/^https?:\/\//i.test(j.url) ? (
                        <span className="font-medium">{j.title}</span>
                      ) : (
                        <a href={j.url} target="_blank" rel="noreferrer" className="font-medium text-indigo-700 hover:underline dark:text-indigo-300">
                          {j.title}
                        </a>
                      )}
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {j.company || '—'}
                        {j.experienceText ? ` · ${j.experienceText}` : ''}
                      </div>
                      {showSafety && j.safety && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          <SafetyBadge
                            level={j.safety.level}
                            count={j.safety.flags.length}
                            title={j.safety.flags.length ? j.safety.flags.join('\n') : 'No red flags found'}
                          />
                          {j.safety.freshness !== 'unknown' && (
                            <Chip tone={FRESHNESS_TONE[j.safety.freshness]} title={j.safety.freshnessText}>
                              {FRESHNESS_LABEL[j.safety.freshness]}
                            </Chip>
                          )}
                        </div>
                      )}
                      {(j.warnings ?? []).length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {j.warnings!.map((w) => (
                            <Chip key={w.kind} tone={w.kind === 'experience-gap' ? 'red' : 'amber'}>
                              ⚠ {w.kind === 'experience-gap' ? 'Experience gap' : 'Seniority mismatch'}
                            </Chip>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">{j.source}</td>
                    <td className="max-w-[18rem] px-3 py-2.5">
                      <div className="flex flex-wrap gap-1" title={pref.length ? `Nice to have: ${pref.map((p) => p.name).join(', ')}` : undefined}>
                        {req.length === 0 && <span className="text-xs text-emerald-600 dark:text-emerald-400">None 🎉</span>}
                        {req.slice(0, 5).map((m) => (
                          <Chip key={m.key} tone="red">
                            {m.name}
                          </Chip>
                        ))}
                        {req.length > 5 && <Chip tone="grey">+{req.length - 5}</Chip>}
                        {pref.length > 0 && <span className="text-[11px] text-slate-500">+{pref.length} nice-to-have</span>}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusSelect value={j.status} onChange={(s) => setStatus(j.id, s)} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400" title={`Updated ${new Date(j.updatedAt).toLocaleString()}`}>
                      {new Date(j.savedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </td>
                    <td className="px-3 py-2.5">
                      <button
                        onClick={() => remove(j)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30"
                        title="Delete"
                        aria-label={`Delete ${j.title}`}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
