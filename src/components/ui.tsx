import type { ReactNode } from 'react';
import { safetyBadge, VERDICT_LABEL, type FreshnessLabel, type RiskLevel, type Verdict } from '../engine';
import { JOB_STATUSES, type JobStatus } from '../storage/types';

export const VERDICT_STYLE: Record<Verdict, { stroke: string; text: string; badge: string }> = {
  ready: {
    stroke: '#10b981',
    text: 'text-emerald-600 dark:text-emerald-400',
    badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300',
  },
  almost: {
    stroke: '#f59e0b',
    text: 'text-amber-600 dark:text-amber-400',
    badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
  },
  notyet: {
    stroke: '#ef4444',
    text: 'text-red-600 dark:text-red-400',
    badge: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
  },
};

export function ScoreRing({ score, verdict, size = 104 }: { score: number; verdict: Verdict; size?: number }) {
  const stroke = 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const style = VERDICT_STYLE[verdict];
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${score}% match`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-slate-200 dark:stroke-slate-700" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={style.stroke}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(100, score)) / 100)}
          style={{ transition: 'stroke-dashoffset 600ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-2xl font-bold ${style.text}`}>{score}%</span>
        <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">match</span>
      </div>
    </div>
  );
}

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${VERDICT_STYLE[verdict].badge}`}>
      {VERDICT_LABEL[verdict]}
    </span>
  );
}

export type ChipTone = 'green' | 'yellow' | 'red' | 'amber' | 'grey';

const CHIP_TONE: Record<ChipTone, string> = {
  green: 'bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-200 dark:ring-emerald-800',
  yellow: 'bg-yellow-50 text-yellow-800 ring-yellow-300 dark:bg-yellow-900/40 dark:text-yellow-200 dark:ring-yellow-700',
  red: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-900/40 dark:text-red-200 dark:ring-red-800',
  amber: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-900/30 dark:text-orange-200 dark:ring-orange-800',
  grey: 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700',
};

export function Chip({
  children,
  tone,
  title,
  onClick,
  active,
}: {
  children: ReactNode;
  tone: ChipTone;
  title?: string;
  onClick?: () => void;
  active?: boolean;
}) {
  const cls = `inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${CHIP_TONE[tone]} ${
    active ? 'outline outline-2 outline-indigo-500' : ''
  }`;
  return onClick ? (
    <button type="button" className={`${cls} hover:brightness-95 dark:hover:brightness-125`} title={title} onClick={onClick}>
      {children}
    </button>
  ) : (
    <span className={cls} title={title}>
      {children}
    </span>
  );
}

export function StatusSelect({
  value,
  onChange,
  className = '',
}: {
  value: JobStatus;
  onChange: (s: JobStatus) => void;
  className?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as JobStatus)}
      className={`rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-600 dark:bg-slate-800 ${className}`}
      aria-label="Application status"
    >
      {JOB_STATUSES.map((s) => (
        <option key={s} value={s}>
          {s}
        </option>
      ))}
    </select>
  );
}

export const btn = {
  primary:
    'inline-flex items-center justify-center gap-1 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50',
  secondary:
    'inline-flex items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:hover:bg-slate-700',
  ghost: 'text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400',
};

export function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="mt-3">
      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {title}
        {count !== undefined && <span className="ml-1 font-normal">({count})</span>}
      </h3>
      {children}
    </section>
  );
}

export const RISK_TONE: Record<RiskLevel, ChipTone> = { ok: 'green', caution: 'amber', high: 'red' };
export const FRESHNESS_TONE: Record<FreshnessLabel, ChipTone> = { fresh: 'green', ageing: 'amber', ghost: 'red', unknown: 'grey' };

/** "✅ No red flags" / "⚠️ 2 possible red flags" / "🚩 High risk (4)" */
export function SafetyBadge({ level, count, title }: { level: RiskLevel; count: number; title?: string }) {
  return (
    <Chip tone={RISK_TONE[level]} title={title}>
      {safetyBadge(level, count)}
    </Chip>
  );
}

export const scoreTone = (score: number) =>
  score >= 75 ? VERDICT_STYLE.ready.badge : score >= 50 ? VERDICT_STYLE.almost.badge : VERDICT_STYLE.notyet.badge;
