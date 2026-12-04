/** Pure helpers for saved jobs (no chrome APIs) so they can be unit-tested. */
import { analyzeJob, ENGINE_VERSION } from '../engine';
import type { AnalysisResult, CustomSkill, Profile } from '../engine/types';
import type { JobSource, JobStatus, SavedJob } from './types';

const TRACKING_PARAMS = /^(?:utm_.*|trk|trkInfo|refId|trackingId|lipi|src|source|ref|referrer|fbclid|gclid|mc_.*|si|from)$/i;

/** Canonical form of a job URL so the same post is never saved twice. */
export function canonicalUrl(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return raw.trim();
  }
  u.hash = '';
  const host = u.hostname.replace(/^www\./, '').replace(/^[a-z]{2}\.linkedin\.com$/, 'linkedin.com');

  if (host.endsWith('linkedin.com')) {
    // /jobs/view/123/ or /jobs/view/some-title-123/ or ?currentJobId=123 on search/collections pages
    const id =
      u.searchParams.get('currentJobId') ??
      /\/jobs\/view\/(?:[^/]*?-)?(\d{6,})/.exec(u.pathname)?.[1] ??
      null;
    if (id) return `https://www.linkedin.com/jobs/view/${id}/`;
  }
  if (host.endsWith('naukri.com')) {
    return `https://www.naukri.com${u.pathname.replace(/\/+$/, '')}`;
  }
  for (const k of [...u.searchParams.keys()]) if (TRACKING_PARAMS.test(k)) u.searchParams.delete(k);
  u.hostname = u.hostname.replace(/^www\./, '');
  return u.toString().replace(/\/(\?|$)/, '$1');
}

export function sourceFromUrl(url: string): JobSource {
  if (url.startsWith('pasted:')) return 'Pasted';
  try {
    const h = new URL(url).hostname;
    if (h.includes('linkedin.')) return 'LinkedIn';
    if (h.includes('naukri.')) return 'Naukri';
    return 'Other';
  } catch {
    return 'Pasted';
  }
}

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function snapshot(
  a: AnalysisResult,
): Pick<SavedJob, 'score' | 'verdict' | 'missing' | 'experienceText' | 'warnings' | 'engineVersion'> {
  return {
    score: a.score,
    verdict: a.verdict,
    warnings: a.warnings,
    missing: [...a.missingRequired, ...a.missingPreferred].map((r) => ({
      key: r.key,
      name: r.name,
      importance: r.importance,
      tip: r.tip,
    })),
    experienceText: a.experience.text,
    engineVersion: ENGINE_VERSION,
  };
}

export interface JobDraft {
  url: string;
  title: string;
  company: string;
  description: string;
  status: JobStatus;
}

/** Insert or update (matched by canonical URL). Returns the new list and the saved job. */
export function upsertJob(
  jobs: SavedJob[],
  draft: JobDraft,
  analysis: AnalysisResult,
  now = Date.now(),
): { jobs: SavedJob[]; job: SavedJob; updated: boolean } {
  const url = draft.url.startsWith('pasted:') ? draft.url : canonicalUrl(draft.url);
  const existing = jobs.find((j) => j.url === url);
  const job: SavedJob = {
    id: existing?.id ?? newId(),
    url,
    title: draft.title.trim() || existing?.title || 'Untitled job',
    company: draft.company.trim() || existing?.company || '',
    source: sourceFromUrl(url),
    status: draft.status,
    description: draft.description,
    savedAt: existing?.savedAt ?? now,
    updatedAt: now,
    ...snapshot(analysis),
  };
  const next = existing ? jobs.map((j) => (j.id === existing.id ? job : j)) : [job, ...jobs];
  return { jobs: next, job, updated: !!existing };
}

/** Re-run the engine on every saved job (after a profile change or engine upgrade). */
export function rescoreJobs(jobs: SavedJob[], profile: Profile, custom: CustomSkill[]): SavedJob[] {
  return jobs.map((j) => ({
    ...j,
    ...snapshot(analyzeJob({ text: j.description, title: j.title, company: j.company }, profile, custom)),
  }));
}

export function analyzeSaved(j: SavedJob, profile: Profile, custom: CustomSkill[]): AnalysisResult {
  return analyzeJob({ text: j.description, title: j.title, company: j.company }, profile, custom);
}

// ───────────────────────────── CSV ─────────────────────────────

function csvCell(v: string | number): string {
  let s = String(v ?? '');
  // Prevent CSV/formula injection when opened in Excel/Sheets.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function jobsToCsv(jobs: SavedJob[]): string {
  const header = [
    'Match %', 'Verdict', 'Title', 'Company', 'Source', 'Status', 'Missing required', 'Missing nice-to-have',
    'Experience asked', 'Warnings', 'URL', 'Saved on', 'Updated on',
  ];
  const date = (t: number) => new Date(t).toISOString().slice(0, 10);
  const rows = jobs.map((j) => [
    j.score,
    j.verdict,
    j.title,
    j.company,
    j.source,
    j.status,
    j.missing.filter((m) => m.importance === 'required').map((m) => m.name).join('; '),
    j.missing.filter((m) => m.importance === 'preferred').map((m) => m.name).join('; '),
    j.experienceText ?? '',
    (j.warnings ?? []).map((w) => w.message).join('; '),
    j.url.startsWith('pasted:') ? '' : j.url,
    date(j.savedAt),
    date(j.updatedAt),
  ]);
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}
