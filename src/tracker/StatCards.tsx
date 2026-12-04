import type { SavedJob } from '../storage/types';

export default function StatCards({ jobs }: { jobs: SavedJob[] }) {
  const ready = jobs.filter((j) => j.score >= 75).length;
  const active = jobs.filter((j) => j.status === 'Applied' || j.status === 'Interview').length;
  const avg = jobs.length ? Math.round(jobs.reduce((s, j) => s + j.score, 0) / jobs.length) : 0;

  const cards = [
    { label: 'Jobs tracked', value: jobs.length, accent: 'text-indigo-600 dark:text-indigo-400' },
    { label: 'Ready (75%+)', value: ready, accent: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'Applied / interviewing', value: active, accent: 'text-sky-600 dark:text-sky-400' },
    { label: 'Average match', value: jobs.length ? `${avg}%` : '—', accent: 'text-amber-600 dark:text-amber-400' },
  ];

  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {cards.map((c) => (
        <div key={c.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{c.label}</div>
          <div className={`mt-1 text-3xl font-bold ${c.accent}`}>{c.value}</div>
        </div>
      ))}
    </div>
  );
}
