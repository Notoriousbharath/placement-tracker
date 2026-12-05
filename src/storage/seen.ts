/**
 * Repost tracking: a lightweight "seen" record for every job the popup analyses, kept in
 * chrome.storage.local (key "seen", max SAFETY.thresholds.seenMax records, oldest removed).
 * Pure helpers — the chrome wrappers are in storage.ts.
 */
import { SAFETY } from '../engine/safety';
import { canonicalUrl } from './jobs';

export interface SeenRecord {
  /** Canonical URL. */
  key: string;
  /** Site job id (LinkedIn/Naukri number) or the canonical URL. */
  jobId: string;
  /** Normalised company and title. */
  company: string;
  title: string;
  /** Exact hash of the normalised JD, and a 64-bit similarity fingerprint (hex). */
  hash: string;
  sim: string;
  firstSeen: number;
  lastSeen: number;
  postedText: string | null;
  /** Estimated posting time (now − age) and its granularity in days. */
  postedAt: number | null;
  postedUnitDays: number | null;
}

export interface SeenInput {
  url: string;
  title: string;
  company: string;
  text: string;
  postedText?: string | null;
  ageDays?: number | null;
  ageUnitDays?: number | null;
}

const DAY = 86_400_000;
const T = SAFETY.thresholds;

export function jobIdFromUrl(key: string): string {
  return (
    /linkedin\.com\/jobs\/view\/(\d+)/.exec(key)?.[1] ??
    /naukri\.com\/.*?-(\d{9,})(?:$|[/?])/.exec(key)?.[1] ??
    /[?&](?:jk|gh_jid|jobId|job_id|id)=([\w-]+)/i.exec(key)?.[1] ??
    key
  );
}

export const normCompany = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(?:pvt|private|ltd|limited|inc|llc|llp|corp|corporation|co|company|technologies|technology|solutions|services|india|global)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const normTitle = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9+#. ]+/g, ' ')
    .replace(/\b(?:urgent|urgently|hiring|immediate|joiners?|wfh|remote|hybrid|onsite|opening|required|for|the|a|an)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function titleSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const A = new Set(a.split(' ')), B = new Set(b.split(' '));
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

const normText = (s: string) => s.toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').trim();

function fnv1a(s: string, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const hex32 = (n: number) => n.toString(16).padStart(8, '0');

/** Exact hash of the normalised text. */
export const textHash = (text: string) => {
  const t = normText(text);
  return hex32(fnv1a(t)) + hex32(fnv1a(t, 0x01234567));
};

/** 64-bit SimHash over 3-word shingles: near-identical JDs differ in only a few bits. */
export function simHash(text: string): string {
  const words = normText(text).split(' ').filter(Boolean);
  const v = new Array<number>(64).fill(0);
  const n = Math.max(1, words.length - 2);
  for (let i = 0; i < n; i++) {
    const sh = words.slice(i, i + 3).join(' ');
    const lo = fnv1a(sh), hi = fnv1a(sh, 0x9747b28c);
    for (let b = 0; b < 32; b++) {
      v[b] += (lo >>> b) & 1 ? 1 : -1;
      v[b + 32] += (hi >>> b) & 1 ? 1 : -1;
    }
  }
  let lo = 0, hi = 0;
  for (let b = 0; b < 32; b++) {
    if (v[b] > 0) lo |= 1 << b;
    if (v[b + 32] > 0) hi |= 1 << b;
  }
  return hex32(hi >>> 0) + hex32(lo >>> 0);
}

export function hamming(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < 16; i += 8) {
    let x = (parseInt(a.slice(i, i + 8), 16) ^ parseInt(b.slice(i, i + 8), 16)) >>> 0;
    while (x) {
      x &= x - 1;
      d++;
    }
  }
  return d;
}

export function makeSeenRecord(input: SeenInput, now = Date.now()): SeenRecord {
  const key = canonicalUrl(input.url);
  return {
    key,
    jobId: jobIdFromUrl(key),
    company: normCompany(input.company),
    title: normTitle(input.title),
    hash: textHash(input.text),
    sim: simHash(input.text),
    firstSeen: now,
    lastSeen: now,
    postedText: input.postedText ?? null,
    postedAt: input.ageDays != null ? now - input.ageDays * DAY : null,
    postedUnitDays: input.ageUnitDays ?? null,
  };
}

/**
 * Has this job been seen before as a different listing (different job id), or with an
 * older posting date? Same company + similar title + same/similar JD. Returns the date it
 * was first seen, or null.
 */
export function findRepost(records: SeenRecord[], cur: SeenRecord): number | null {
  if (!cur.company) return null;
  let first: number | null = null;
  for (const r of records) {
    if (r.company !== cur.company) continue;
    if (titleSimilarity(r.title, cur.title) < T.repostTitleSimilarity) continue;
    if (r.hash !== cur.hash && hamming(r.sim, cur.sim) > T.repostMaxHamming) continue;
    const otherListing = r.jobId !== cur.jobId;
    const tolerance = Math.max(T.repostMinShiftDays, r.postedUnitDays ?? 0, cur.postedUnitDays ?? 0) * DAY;
    const fresherDate = r.postedAt != null && cur.postedAt != null && cur.postedAt - r.postedAt > tolerance;
    if (otherListing || fresherDate) first = Math.min(first ?? Infinity, r.firstSeen);
  }
  return first;
}

/**
 * Add or refresh the record for this listing. The first-seen date and the original
 * posting date are kept so later views can be compared with them.
 */
export function upsertSeen(records: SeenRecord[], cur: SeenRecord, max = T.seenMax): SeenRecord[] {
  const old = records.find((r) => r.key === cur.key);
  const rec: SeenRecord = old
    ? {
        ...cur,
        firstSeen: old.firstSeen,
        postedAt: old.postedAt ?? cur.postedAt,
        postedText: old.postedText ?? cur.postedText,
        postedUnitDays: old.postedAt != null ? old.postedUnitDays : cur.postedUnitDays,
      }
    : cur;
  const next = [...records.filter((r) => r.key !== cur.key), rec];
  if (next.length <= max) return next;
  return next.sort((a, b) => a.lastSeen - b.lastSeen).slice(next.length - max);
}
