import { useEffect, useMemo, useRef, useState } from 'react';
import { SELECTORS } from '../config/selectors';
import {
  analyzeJob,
  FRESHNESS_LABEL,
  freshnessLine,
  parseFreshness,
  type CustomSkill,
  type Profile,
  type Requirement,
  type SafetyResult,
} from '../engine';
import { extractJob, type ExtractedJob } from '../extract/extractJob';
import { pickBest } from '../extract/pickBest';
import { decide } from '../extract/decide';
import { Chip, FRESHNESS_TONE, SafetyBadge, ScoreRing, Section, StatusSelect, VerdictBadge, btn } from '../components/ui';
import { canonicalUrl, newId, safetyFor, upsertJob } from '../storage/jobs';
import { findRepost, makeSeenRecord, upsertSeen } from '../storage/seen';
import { customId, loadAll, loadSeen, safetyEnabled, saveJobs, saveProfile, saveSeen, type AppData } from '../storage/storage';
import type { JobStatus } from '../storage/types';

type Phase = 'loading' | 'result' | 'paste' | 'notjob';

const openTracker = () => chrome.tabs.create({ url: chrome.runtime.getURL('tracker.html') });

async function readActiveTab(): Promise<{ job?: ExtractedJob; tabUrl?: string; error?: string }> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return { error: 'No active tab.' };
  const tabUrl = tab.url;
  if (tabUrl && !/^https?:/i.test(tabUrl)) return { tabUrl, error: "Chrome doesn't let extensions read this page." };
  const run = (allFrames: boolean) =>
    chrome.scripting.executeScript({ target: { tabId: tab.id!, allFrames }, func: extractJob, args: [SELECTORS] });
  try {
    // Read every frame we're allowed to (activeTab = the tab's own origin), in case the job
    // panel is rendered inside a same-origin frame. Fall back to the main frame only.
    let results: chrome.scripting.InjectionResult<Awaited<ReturnType<typeof extractJob>>>[];
    try {
      results = await run(true);
    } catch {
      results = await run(false);
    }
    return { job: pickBest(results.map((r) => ({ job: r.result, main: r.frameId === 0 }))), tabUrl };
  } catch (e) {
    return { tabUrl, error: `Couldn't read this page (${(e as Error).message}).` };
  }
}


export default function Popup() {
  const [data, setData] = useState<AppData | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [notice, setNotice] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [usedSelection, setUsedSelection] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const pastedId = useRef(`pasted:${newId()}`);

  const [status, setStatus] = useState<JobStatus>('Saved');
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [openTech, setOpenTech] = useState<string | null>(null);
  const page = useRef<{ job?: ExtractedJob; error?: string }>({});
  const [pageInfo, setPageInfo] = useState('');
  const [repostFirstSeen, setRepostFirstSeen] = useState<number | null>(null);

  function show() {
    const d = decide(page.current.job, { minDescriptionLength: SELECTORS.minDescriptionLength, error: page.current.error });
    if (d.phase === 'result') setText(d.text);
    if (d.phase === 'paste') setNotice(d.notice);
    setPhase(d.phase);
    return d;
  }

  /** Repost tracking: compare with earlier views, then record this one. */
  async function trackSeen(job: ExtractedJob, text: string) {
    if (!/^https?:/i.test(job.url)) return;
    const f = parseFreshness(job.pageInfo);
    const cur = makeSeenRecord({ url: job.url, title: job.title, company: job.company, text, ...f });
    const seen = await loadSeen();
    setRepostFirstSeen(findRepost(seen, cur));
    await saveSeen(upsertSeen(seen, cur));
  }

  useEffect(() => {
    (async () => {
      const [appData, read] = await Promise.all([loadAll(), readActiveTab()]);
      setData(appData);
      page.current = read;
      const tabUrl = read.job?.url ?? read.tabUrl ?? '';
      setUrl(/^https?:/i.test(tabUrl) ? tabUrl : '');
      if (read.job) {
        setTitle(read.job.title);
        setCompany(read.job.company);
        setUsedSelection(read.job.usedSelection);
        setPageInfo(read.job.pageInfo ?? '');
      }
      const d = show();
      if (d.phase === 'result' && read.job && safetyEnabled(appData.profile)) {
        trackSeen(read.job, d.text).catch(() => {});
      }
    })();
  }, []);

  const saveUrl = url || pastedId.current;
  const existing = useMemo(() => {
    if (!data) return undefined;
    const key = saveUrl.startsWith('pasted:') ? saveUrl : canonicalUrl(saveUrl);
    return data.jobs.find((j) => j.url === key);
  }, [data, saveUrl]);

  useEffect(() => {
    if (existing) setStatus(existing.status);
  }, [existing]);

  const analysis = useMemo(
    () => (data && text ? analyzeJob({ text, title, company }, data.profile, data.customSkills) : null),
    [data, text, title, company],
  );

  const safety = useMemo<SafetyResult | null>(
    () =>
      data && analysis && safetyEnabled(data.profile)
        ? safetyFor({ description: text, title, company, pageInfo, repostFirstSeen }, analysis)
        : null,
    [data, analysis, text, title, company, pageInfo, repostFirstSeen],
  );

  async function addCustom(term: string, iHaveIt: boolean) {
    if (!data) return;
    const id = customId(term);
    const customSkills: CustomSkill[] = data.customSkills.some((c) => c.id === id)
      ? data.customSkills
      : [...data.customSkills, { id, name: term, aliases: [] }];
    const profile: Profile = iHaveIt && !data.profile.skills.includes(id)
      ? { ...data.profile, skills: [...data.profile.skills, id] }
      : data.profile;
    const jobs = await saveProfile(profile, customSkills);
    setData({ profile, customSkills, jobs });
    setOpenTech(null);
  }

  async function save() {
    if (!data || !analysis) return;
    const res = upsertJob(data.jobs, { url: saveUrl, title, company, description: text, status, pageInfo, repostFirstSeen }, analysis);
    await saveJobs(res.jobs);
    setData({ ...data, jobs: res.jobs });
    setSaveMsg(res.updated ? 'Updated in tracker ✓' : 'Saved to tracker ✓');
    setTimeout(() => setSaveMsg(null), 2500);
  }

  if (phase === 'loading' || !data) {
    return <div className="p-6 text-center text-sm text-slate-500">Reading job post…</div>;
  }

  return (
    <div className="max-h-[590px] overflow-y-auto px-4 pt-4 text-sm">
      <header className="mb-3 flex items-center justify-between">
        <h1 className="text-base font-bold">Placement Tracker</h1>
        <button className={btn.ghost} onClick={openTracker}>
          Open tracker →
        </button>
      </header>

      {phase === 'notjob' && (
        <div className="py-4 text-center">
          <p className="text-base font-semibold">This doesn't look like a job page.</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Tip: select the job description text on the page and click the icon again.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <button
              className={btn.primary}
              onClick={() => {
                setNotice(null);
                setPhase('paste');
              }}
            >
              Paste JD
            </button>
          </div>
        </div>
      )}

      {phase === 'paste' && (
        <div>
          {notice && <p className="mb-2 rounded-md bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">{notice}</p>}
          <div className="mb-2 grid grid-cols-2 gap-2">
            <input className="input" placeholder="Job title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <input className="input" placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} />
          </div>
          <textarea
            className="input h-56 w-full resize-y font-mono text-xs"
            placeholder="Paste the full job description here…"
            value={pasteDraft}
            onChange={(e) => setPasteDraft(e.target.value)}
            autoFocus
          />
          <div className="mt-2 flex gap-2">
            <button
              className={btn.primary}
              disabled={pasteDraft.trim().length < 30}
              onClick={() => {
                setText(pasteDraft.trim());
                setUsedSelection(false);
                setPhase('result');
              }}
            >
              Analyze
            </button>
            {text && (
              <button className={btn.secondary} onClick={() => setPhase('result')}>
                Cancel
              </button>
            )}
          </div>
        </div>
      )}

      {phase === 'result' && analysis && (
        <div>
          <div className="flex items-center gap-4">
            <ScoreRing score={analysis.score} verdict={analysis.verdict} />
            <div className="min-w-0 flex-1">
              <VerdictBadge verdict={analysis.verdict} />
              <h2 className="mt-1 truncate text-base font-semibold" title={title}>
                {title || 'Untitled job'}
              </h2>
              <p className="truncate text-slate-600 dark:text-slate-400">{company || '—'}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{experienceLine(analysis.experience, analysis.userYears)}</p>
            </div>
          </div>

          {analysis.warnings.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {analysis.warnings.map((w) => (
                <Chip
                  key={w.kind}
                  tone={w.kind === 'experience-gap' ? 'red' : 'amber'}
                  title={
                    w.kind === 'experience-gap'
                      ? 'You have less than 60% of the required years, so the score is capped at 49%.'
                      : 'Senior title — usually needs 6+ years.'
                  }
                >
                  ⚠ {w.message}
                </Chip>
              ))}
            </div>
          )}

          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {usedSelection ? 'Using your selected text. ' : ''}
            {analysis.requirements.length} skills detected ·{' '}
            <button
              className={btn.ghost + ' text-xs'}
              onClick={() => {
                setPasteDraft(text);
                setNotice(null);
                setPhase('paste');
              }}
            >
              Edit / paste JD
            </button>
          </p>

          {analysis.requirements.length === 0 && (
            <p className="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
              No known skills found. Is this a job description? Try selecting the JD text or pasting it.
            </p>
          )}

          {safety && <SafetyPanel safety={safety} />}

          <ChipGroup title="I have" reqs={analysis.have} tone="green" />
          <ChipGroup title="Partial" reqs={analysis.partial} tone="yellow" />
          <ChipGroup title="Missing — required" reqs={analysis.missingRequired} tone="red" />
          <ChipGroup title="Missing — nice to have" reqs={analysis.missingPreferred} tone="amber" />

          {analysis.otherTech.length > 0 && (
            <Section title="Other tech mentioned" count={analysis.otherTech.length}>
              <div className="flex flex-wrap gap-1.5">
                {analysis.otherTech.map((t) => (
                  <Chip key={t} tone="grey" active={openTech === t} title="Click to add as a skill" onClick={() => setOpenTech(openTech === t ? null : t)}>
                    {t} <span aria-hidden>+</span>
                  </Chip>
                ))}
              </div>
              {openTech && (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-slate-50 p-2 dark:bg-slate-800">
                  <span className="text-xs font-medium">{openTech}:</span>
                  <button className={btn.secondary + ' !py-0.5 text-xs'} onClick={() => addCustom(openTech, true)}>
                    + Add to my skills
                  </button>
                  <button className={btn.secondary + ' !py-0.5 text-xs'} onClick={() => addCustom(openTech, false)}>
                    + Track as skill
                  </button>
                </div>
              )}
            </Section>
          )}

          {analysis.learn.length > 0 && (
            <Section title="What to learn" count={analysis.learn.length}>
              <ol className="space-y-2">
                {analysis.learn.map((l) => (
                  <li key={l.key} className="rounded-md border border-slate-200 p-2 dark:border-slate-700">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{l.name}</span>
                      <span
                        className={`rounded px-1.5 text-[10px] font-semibold uppercase ${
                          l.status === 'partial'
                            ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-200'
                            : l.importance === 'required'
                              ? 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-200'
                              : 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-200'
                        }`}
                      >
                        {l.status === 'partial' ? 'partial' : l.importance}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{l.tip}</p>
                  </li>
                ))}
              </ol>
            </Section>
          )}

          <div className="sticky bottom-0 -mx-4 mt-4 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
            {saveMsg && (
              <p className="mb-2 text-center text-xs font-medium text-emerald-600 dark:text-emerald-400" role="status">
                {saveMsg}
              </p>
            )}
            <div className="flex items-center gap-2">
              <StatusSelect value={status} onChange={setStatus} />
              <button className={btn.primary + ' flex-1 whitespace-nowrap'} onClick={save}>
                {existing ? 'Update in tracker' : 'Save to tracker'}
              </button>
              <button className={btn.secondary + ' whitespace-nowrap'} onClick={openTracker}>
                Open tracker
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Job Safety Check — shown separately; it never changes the match %. */
function SafetyPanel({ safety }: { safety: SafetyResult }) {
  const { level, flags, freshness } = safety;
  return (
    <section className="mt-3 rounded-lg border border-slate-200 p-2.5 dark:border-slate-700" aria-label="Job Safety Check">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Job Safety Check</h3>
        <SafetyBadge level={level} count={flags.length} />
      </div>
      {flags.length > 0 && (
        <ul className="mt-1.5 space-y-1 text-xs text-slate-700 dark:text-slate-300">
          {flags.map((f) => (
            <li key={f.id} className="flex gap-1.5">
              <span aria-hidden>{f.category === 'fee' ? '🚩' : '⚠️'}</span>
              <span>{f.message}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
        <span>{freshnessLine(freshness)}</span>
        <Chip tone={FRESHNESS_TONE[freshness.label]}>{FRESHNESS_LABEL[freshness.label]}</Chip>
      </div>
      <p className="mt-1 text-[11px] text-slate-400">Rule-based hints, not a verdict. Not part of the match %.</p>
    </section>
  );
}

function ChipGroup({ title, reqs, tone }: { title: string; reqs: Requirement[]; tone: 'green' | 'yellow' | 'red' | 'amber' }) {
  if (!reqs.length) return null;
  return (
    <Section title={title} count={reqs.length}>
      <div className="flex flex-wrap gap-1.5">
        {reqs.map((r) => (
          <Chip key={r.key} tone={tone} title={chipTitle(r)}>
            {r.status === 'have' && r.satisfiedBy ? `${r.satisfiedBy} (one of ${r.members?.length ?? 2})` : r.name}
            {r.status === 'partial' && r.via && <span className="opacity-70">· via {r.via}</span>}
          </Chip>
        ))}
      </div>
    </Section>
  );
}

function chipTitle(r: Requirement): string {
  const parts = [r.importance === 'required' ? 'Required' : 'Nice to have'];
  if (r.kind === 'group') parts.push(`any one counts: ${r.name.replace(/ \(any one.*$/, '')}`);
  if (r.via) parts.push(`partial credit via ${r.via}`);
  return parts.join(' · ');
}

function experienceLine(e: { min: number | null; max: number | null }, years: number): string {
  if (e.min === null) return `No experience requirement found · you have ${years}`;
  const asks = e.max !== null && e.max !== e.min ? `${e.min}–${e.max}` : e.max === null ? `${e.min}+` : `${e.min}`;
  return `Asks ${asks} yrs · you have ${years}`;
}
