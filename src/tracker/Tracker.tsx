import { useCallback, useEffect, useState } from 'react';
import { btn } from '../components/ui';
import { jobsToCsv } from '../storage/jobs';
import { loadAll, onDataChanged, safetyEnabled, saveJobs, type AppData } from '../storage/storage';
import type { SavedJob } from '../storage/types';
import { downloadText } from './csv';
import JobsTable from './JobsTable';
import LearnNext from './LearnNext';
import ProfileEditor from './ProfileEditor';
import StatCards from './StatCards';

type Tab = 'jobs' | 'profile';

export default function Tracker() {
  const [data, setData] = useState<AppData | null>(null);
  const [tab, setTab] = useState<Tab>(() => (location.hash === '#profile' ? 'profile' : 'jobs'));

  const reload = useCallback(() => loadAll().then(setData), []);
  useEffect(() => {
    reload();
    return onDataChanged(reload);
  }, [reload]);

  useEffect(() => {
    history.replaceState(null, '', tab === 'profile' ? '#profile' : '#');
  }, [tab]);

  const updateJobs = async (jobs: SavedJob[]) => {
    setData((d) => (d ? { ...d, jobs } : d));
    await saveJobs(jobs);
  };

  if (!data) return <div className="p-10 text-center text-slate-500">Loading…</div>;

  const tabCls = (t: Tab) =>
    `rounded-md px-3 py-1.5 text-sm font-medium ${
      tab === t
        ? 'bg-indigo-600 text-white'
        : 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <img src="/icons/icon48.png" alt="" className="h-8 w-8" />
        <h1 className="text-2xl font-bold">Placement Tracker</h1>
        <nav className="ml-4 flex gap-1">
          <button className={tabCls('jobs')} onClick={() => setTab('jobs')}>
            Jobs
          </button>
          <button className={tabCls('profile')} onClick={() => setTab('profile')}>
            My profile
          </button>
        </nav>
        <div className="ml-auto">
          <button
            className={btn.secondary}
            disabled={!data.jobs.length}
            onClick={() => downloadText(`placement-tracker-${new Date().toISOString().slice(0, 10)}.csv`, jobsToCsv(data.jobs))}
          >
            ⬇ Export CSV
          </button>
        </div>
      </header>

      {tab === 'jobs' ? (
        <>
          <StatCards jobs={data.jobs} />
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <JobsTable jobs={data.jobs} onChange={updateJobs} showSafety={safetyEnabled(data.profile)} />
            </div>
            <LearnNext jobs={data.jobs} />
          </div>
        </>
      ) : (
        <ProfileEditor data={data} onSaved={setData} />
      )}

      <footer className="mt-10 text-center text-xs text-slate-400">
        All data is stored locally in your browser (chrome.storage.local). No servers, no AI.
      </footer>
    </div>
  );
}
