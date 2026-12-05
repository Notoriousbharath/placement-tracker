/**
 * Job Safety Check — rule-based red flags and ghost-job risk. Pure, no network, no AI.
 *
 * Separate from the match %: nothing here changes the score. Every pattern and threshold
 * lives in SAFETY below, so it can be tuned without touching the logic. Wording shown to
 * the user always says "possible", never "fake".
 */
import { parseExperience } from './experience';

// ───────────────────────────── types ─────────────────────────────

export type SafetyCategory = 'fee' | 'scam' | 'contact' | 'salary' | 'expired' | 'quality' | 'ghost';
export type RiskLevel = 'ok' | 'caution' | 'high';
export type FreshnessLabel = 'fresh' | 'ageing' | 'ghost' | 'unknown';

export interface SafetyFlag {
  id: string;
  category: SafetyCategory;
  /** One-line reason shown to the user. */
  message: string;
}

export interface Freshness {
  label: FreshnessLabel;
  /** Days since posting (estimated from "3 weeks ago" etc.), null if not shown. */
  ageDays: number | null;
  /** Granularity of ageDays in days ("1 month ago" → 30), used for repost comparisons. */
  ageUnitDays: number | null;
  /** e.g. "Posted 1 month ago" */
  postedText: string | null;
  applicants: number | null;
  /** e.g. "Over 100 applicants" */
  applicantsText: string | null;
  /** The page says "Reposted", or the repost tracker matched an earlier view. */
  reposted: boolean;
  talentPool: boolean;
}

export interface SafetyResult {
  level: RiskLevel;
  flags: SafetyFlag[];
  freshness: Freshness;
}

export interface SafetyInput {
  /** The job description (or selected text). */
  text: string;
  title?: string;
  company?: string;
  /** Short page lines read near the job header: posted age, applicants, "Reposted", expiry banners. */
  pageInfo?: string;
  /** Number of skills/requirements the matching engine detected. */
  skillsFound: number;
  /** From the repost tracker: the date this job (or a near-identical one) was first seen. */
  repostFirstSeen?: number | null;
  /** "now" for relative dates (tests, re-scoring saved jobs at their save time). */
  now?: number;
}

// ───────────────────────────── configuration ─────────────────────────────

interface Rule {
  id: string;
  category: SafetyCategory;
  patterns: RegExp[];
  /** Message; "{m}" is replaced by the matched text. */
  message: string;
  /** Ignore matches preceded by "no / never / don't …" in the same sentence. */
  negatable?: boolean;
}

export const SAFETY = {
  thresholds: {
    /** Flags needed for Caution / High risk. Any fee request is High risk on its own. */
    cautionFlags: 1,
    highFlags: 3,
    minDescriptionChars: 400,
    /** Share of upper-case letters (of all letters) that counts as shouting. */
    capsRatio: 0.35,
    capsMinLetters: 150,
    /** "!!!" anywhere, or this many "!" in total. */
    maxExclamations: 5,
    /** Urgency words needed to flag. */
    urgencyCount: 3,
    /** Fresher / 0–1 yr roles above this (LPA) are flagged. */
    fresherMaxLpa: 15,
    /** Salary range max > ratio × min is flagged. */
    salaryRangeRatio: 4,
    /** "Big round salary with almost no role details". */
    roundSalaryMinLpa: 10,
    roundSalaryMinUsd: 100_000,
    thinDescriptionChars: 700,
    thinMaxSkills: 1,
    /** Freshness. */
    freshDays: 14,
    ghostDays: 45,
    highApplicants: 100,
    /** Repost tracker. */
    seenMax: 2000,
    repostTitleSimilarity: 0.6,
    /** Max differing bits (of 64) for two JD fingerprints to count as "similar". */
    repostMaxHamming: 8,
    /** A posted date must move at least this many days (or the text's granularity) to count as fresher. */
    repostMinShiftDays: 7,
    usdToInr: 85,
  },

  /** Text before a match (same sentence) that negates it: "we never charge a registration fee". */
  negation: /\b(?:no|not|never|nor|without|don'?t|doesn'?t|does\s+not|do\s+not|will\s+not|won'?t|zero|free\s+of|nobody|neither)\b[^.!?\n]{0,50}$/i,

  rules: [
    {
      id: 'fee',
      category: 'fee',
      negatable: true,
      message: 'Asks for a fee or deposit ("{m}") — genuine employers don’t charge you to apply or join',
      patterns: [
        /\b(?:registration|joining|training|security|processing|onboarding|application|interview|documentation|verification|kit|uniform|placement|refundable)\s+(?:fees?|charges?|deposit|amount|cost)\b/i,
        /\b(?:fees?|charges?|deposit)\s+(?:of\s+)?(?:rs\.?|₹|inr)\s*[\d,]+/i,
        /\bpay\s+(?:to\s+apply|(?:a\s+|the\s+)?(?:fee|deposit)|before\s+(?:joining|the\s+interview)|rs\.?\s*\d|₹\s*\d)/i,
        /\b(?:refundable|security)\s+deposit\b/i,
      ],
    },
    {
      id: 'no-interview',
      category: 'scam',
      message: 'Promises a job with no interview ("{m}")',
      patterns: [/\bno\s+interviews?\b/i, /\bwithout\s+(?:any\s+)?interviews?\b/i, /\bdirect\s+(?:joining|selection)\s+without\b/i],
    },
    {
      id: 'guarantee',
      category: 'scam',
      negatable: true,
      message: 'Guarantees a job or income ("{m}")',
      patterns: [
        /\b100\s*%\s*(?:job\s+)?(?:guarantee[d]?|placement|job\s+assurance|selection)/i,
        /\bguaranteed\s+(?:job|placement|selection|income|earnings?)\b/i,
        /\bjob\s+guarantee\b/i,
      ],
    },
    {
      id: 'easy-money',
      category: 'scam',
      message: 'Promises easy earnings ("{m}")',
      patterns: [
        /\bearn\s+(?:up\s*to\s+|upto\s+|minimum\s+|min\.?\s+)?(?:rs\.?\s*|₹\s*|inr\s*|\$\s*)?[\d,.]+\s*k?\s*(?:\/-\s*)?(?:per|a|\/|every|each)\s*(?:day|week)\b/i,
        /\bearn\s+(?:rs\.?\s*|₹\s*|inr\s*|\$\s*)?[\d,.]+\s*k?\s*(?:\/-\s*)?(?:daily|weekly)\b/i,
        /\b(?:daily|weekly)\s+(?:payouts?|income|earnings?)\b/i,
        /\b(?:earn|income)\b[^.\n]{0,40}\bfrom\s+(?:your\s+)?home\b/i,
      ],
    },
    {
      id: 'limited-seats',
      category: 'scam',
      message: 'Pressure tactic ("{m}")',
      patterns: [/\blimited\s+(?:seats|slots|spots)\b/i, /\bfew\s+(?:seats|slots)\s+(?:left|remaining)\b/i, /\bseats\s+filling\s+fast\b/i],
    },
    {
      id: 'mlm',
      category: 'scam',
      message: 'Network-marketing / referral-earning wording ("{m}")',
      patterns: [
        /\b(?:MLM|multi[-\s]?level\s+marketing|network\s+marketing|chain\s+marketing|pyramid\s+scheme)\b/i,
        /\brefer\s*(?:&|and|n)\s*earn\b/i,
      ],
    },
    {
      id: 'chat-contact',
      category: 'contact',
      message: 'Asks you to contact them on WhatsApp/Telegram ("{m}")',
      patterns: [
        /\b(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me|telegram\.me)\/\S+/i,
        /\b(?:whats\s*app|telegram)\b[^.\n]{0,40}?\+?\d[\d\s-]{8,}\d/i,
        /\+?\d[\d\s-]{8,}\d[^.\n]{0,25}\b(?:whats\s*app|telegram)\b/i,
      ],
    },
    {
      id: 'personal-email',
      category: 'contact',
      message: 'Personal email address ({m}) instead of a company one',
      patterns: [/\b[\w.+-]+@(?:gmail|googlemail|yahoo|ymail|outlook|hotmail|live|rediffmail|rediff|aol|icloud|protonmail)\.(?:com|co\.in|in|co\.uk)\b/i],
    },
    {
      id: 'unlimited-pay',
      category: 'salary',
      message: 'Unrealistic pay wording ("{m}")',
      patterns: [/\bunlimited\s+(?:earnings?|income|salary|pay|incentives?)\b/i, /\bsky\s+is\s+the\s+limit\b/i],
    },
  ] satisfies Rule[] as Rule[],

  /** Page banners / text saying the job is closed. Checked in the page info and the JD. */
  expired: [
    /\bno\s+longer\s+accepting\s+applications\b/i,
    /\b(?:this\s+)?job\s+(?:has\s+)?(?:been\s+)?expired\b/i,
    /\b(?:this\s+)?job\s+(?:posting\s+)?(?:is\s+)?no\s+longer\s+(?:available|active|open)\b/i,
    /\bposition\s+(?:has\s+been|is)\s+(?:filled|closed)\b/i,
    /\bapplications?\s+(?:are\s+|is\s+)?(?:now\s+)?closed\b/i,
    /\bthis\s+job\s+is\s+closed\b/i,
  ],

  talentPool: [
    /\bfuture\s+(?:opportunities|openings|vacancies|requirements)\b/i,
    /\btalent\s+(?:pool|pipeline|community)\b/i,
    /\balways\s+(?:hiring|looking\s+for\s+(?:talented|great))\b/i,
    /\bevergreen\s+(?:role|position|requisition|job|opening)\b/i,
    /\bgeneral\s+application\b/i,
  ],

  /** Each match counts once towards thresholds.urgencyCount. */
  urgency: /\b(?:urgent(?:ly)?|immediate(?:ly)?|asap|hurry|apply\s+now|today\s+itself|don'?t\s+miss|last\s+date|limited\s+time|walk[-\s]?in\s+today|join\s+today|act\s+fast)\b/gi,

  /** Fresher / entry-level wording (salary check). */
  fresher: /\b(?:freshers?|entry[-\s]level|no\s+experience\s+(?:required|needed)|0\s*(?:-|–|to)\s*1\s*(?:years?|yrs?))\b/i,
  fresherTitle: /\b(?:intern(?:ship)?|trainee|fresher|graduate\s+(?:engineer|trainee))\b/i,

  /** Page info: "Reposted 2 weeks ago", "30+ days ago", "Over 100 applicants", "Date posted: 2026-10-01". */
  postedAgo: /\b(?:(reposted|posted)\s*:?\s*(?:on\s+)?)?(\d+|an?|one|few)\s*(\+)?\s*(minute|min|hour|hr|day|week|month|year)s?\s+ago\b/i,
  /** "Posted today" / "Just now" ("today" alone is too common: "Apply today!"). */
  postedJustNow: /\b(?:reposted|posted)\s*(?:on\s*)?:?\s*(just\s+now|today)\b|\b(just\s+now|moments?\s+ago)\b/i,
  datePosted: /\bdate\s+posted:\s*(\d{4}-\d{2}-\d{2})/i,
  validThrough: /\bvalid\s+through:\s*(\d{4}-\d{2}-\d{2})/i,
  reposted: /\breposted\b/i,
  applicants: [
    // [ \t] (not \s): page-info lines are newline-separated, "Openings: 1\nApplicants: 100+" must not read as "1 Applicants".
    /\b(over[ \t]+)?(\d[\d,]*)[ \t]*(\+)?[ \t]*(?:applicants|applications|people[ \t]+clicked[ \t]+apply)\b/i,
    /\bapplicants[ \t]*:?[ \t]*(\d[\d,]*)[ \t]*(\+)?/i,
  ],
};

const T = SAFETY.thresholds;
const DAY = 86_400_000;

// ───────────────────────────── helpers ─────────────────────────────

function firstMatch(text: string, patterns: RegExp[], negatable = false): string | null {
  for (const p of patterns) {
    const re = new RegExp(p.source, p.flags.includes('g') ? p.flags : p.flags + 'g');
    for (const m of text.matchAll(re)) {
      if (negatable && SAFETY.negation.test(text.slice(Math.max(0, m.index! - 60), m.index))) continue;
      return m[0].trim().replace(/\s+/g, ' ');
    }
  }
  return null;
}

const snip = (s: string, max = 50) => (s.length > max ? s.slice(0, max - 1) + '…' : s);

// ── salary ──

export interface Salary {
  currency: 'INR' | 'USD';
  /** Annual, in LPA for INR and dollars for USD. */
  min: number;
  max: number;
  raw: string;
  /** The stated numbers are big round numbers (e.g. 50,000 / 25 LPA / $200k). */
  round: boolean;
}

const num = (s: string) => Number(s.replace(/,/g, ''));

/** Parse INR (LPA, lakh, ₹ per month / per annum) and USD salaries from text. */
export function parseSalaries(text: string): Salary[] {
  const out: Salary[] = [];
  const taken: [number, number][] = [];
  const free = (a: number, b: number) => !taken.some(([x, y]) => a < y && b > x);
  const add = (m: RegExpMatchArray, s: Omit<Salary, 'raw'>) => {
    const a = m.index!, b = a + m[0].length;
    if (!free(a, b) || !(s.min > 0) || !(s.max >= s.min)) return;
    taken.push([a, b]);
    out.push({ ...s, raw: m[0].trim() });
  };
  const RS = String.raw`(?:₹|rs\.?|inr)`;
  const RANGE = String.raw`\s*(?:-|–|to)\s*`;

  // ₹ 25,000 – 40,000 per month / Rs 30k pm
  const monthly = new RegExp(
    String.raw`${RS}\s*([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:\/-)?(?:${RANGE}${RS}?\s*([\d,]+(?:\.\d+)?)\s*(k)?\s*(?:\/-)?)?\s*(?:per\s+month|\/\s*month|p\.?\s*m\.?(?![a-z])|monthly|a\s+month)`,
    'gi',
  );
  for (const m of text.matchAll(monthly)) {
    const lo = num(m[1]) * (m[2] ? 1000 : 1);
    const hi = m[3] ? num(m[3]) * (m[4] ? 1000 : 1) : lo;
    add(m, { currency: 'INR', min: (lo * 12) / 1e5, max: (hi * 12) / 1e5, round: hi >= 10_000 && hi % 10_000 === 0 });
  }
  // 12 - 18 LPA / 3-5 Lacs P.A. / ₹ 8 lakh
  const lpa = new RegExp(
    String.raw`(?:${RS}\s*)?(\d+(?:\.\d+)?)(?:${RANGE}(?:${RS}\s*)?(\d+(?:\.\d+)?))?\s*(?:lpa|lakhs?|lacs?|lakh)\b`,
    'gi',
  );
  for (const m of text.matchAll(lpa)) {
    const lo = Number(m[1]), hi = m[2] ? Number(m[2]) : lo;
    add(m, { currency: 'INR', min: lo, max: hi, round: Number.isInteger(hi) && hi % 5 === 0 });
  }
  // ₹ 12,00,000 per annum
  const annual = new RegExp(String.raw`${RS}\s*([\d,]{6,})(?:${RANGE}${RS}?\s*([\d,]{6,}))?`, 'gi');
  for (const m of text.matchAll(annual)) {
    const lo = num(m[1]), hi = m[2] ? num(m[2]) : lo;
    if (lo < 100_000) continue; // "₹50,000" without "per month" is not an annual figure
    add(m, { currency: 'INR', min: lo / 1e5, max: hi / 1e5, round: hi % 100_000 === 0 });
  }
  // $120,000 - $150,000 / $90k-$120k
  for (const m of text.matchAll(/\$\s*([\d,]+(?:\.\d+)?)\s*(k)?(?:\s*(?:-|–|to)\s*\$?\s*([\d,]+(?:\.\d+)?)\s*(k)?)?/gi)) {
    const lo = num(m[1]) * (m[2] ? 1000 : 1);
    const hi = m[3] ? num(m[3]) * (m[4] || m[2] ? 1000 : 1) : lo;
    if (hi < 1000) continue; // "$5 per day" is handled by the easy-money rule
    add(m, { currency: 'USD', min: lo, max: hi, round: hi % 10_000 === 0 });
  }
  return out;
}

function salaryFlags(input: SafetyInput, text: string): SafetyFlag[] {
  const flags: SafetyFlag[] = [];
  const salaries = parseSalaries(text);
  if (!salaries.length) return flags;

  const exp = parseExperience(text);
  const fresher =
    SAFETY.fresher.test(text) ||
    SAFETY.fresherTitle.test(input.title ?? '') ||
    (exp.min !== null && (exp.max ?? exp.min) <= 1);
  const lpa = (s: Salary) => (s.currency === 'INR' ? s.max : (s.max * T.usdToInr) / 1e5);

  const top = salaries.reduce((a, b) => (lpa(b) > lpa(a) ? b : a));
  if (fresher && lpa(top) > T.fresherMaxLpa) {
    flags.push({
      id: 'fresher-salary',
      category: 'salary',
      message: `Fresher / 0–1 yr role offering "${snip(top.raw)}" — unusually high for entry level`,
    });
  }
  const wide = salaries.find((s) => s.max > T.salaryRangeRatio * s.min);
  if (wide) {
    flags.push({ id: 'wide-salary', category: 'salary', message: `Salary range "${snip(wide.raw)}" is unusually wide (max over ${T.salaryRangeRatio}× min)` });
  }
  const thin = input.text.trim().length < T.thinDescriptionChars && input.skillsFound <= T.thinMaxSkills;
  const bigRound = salaries.find(
    (s) => s.round && (s.currency === 'INR' ? s.max >= T.roundSalaryMinLpa : s.max >= T.roundSalaryMinUsd),
  );
  if (thin && bigRound) {
    flags.push({ id: 'round-salary', category: 'salary', message: `Big round salary ("${snip(bigRound.raw)}") with almost no role details` });
  }
  return flags;
}

// ── freshness ──

const UNIT_DAYS: Record<string, number> = { minute: 0, min: 0, hour: 0, hr: 0, day: 1, week: 7, month: 30, year: 365 };

/** Read posted age, applicants and "Reposted" from the page info lines. */
export function parseFreshness(pageInfo: string, now = Date.now()): Omit<Freshness, 'label' | 'talentPool'> {
  let ageDays: number | null = null;
  let ageUnitDays: number | null = null;
  let postedText: string | null = null;

  const ago = SAFETY.postedAgo.exec(pageInfo);
  const justNow = SAFETY.postedJustNow.exec(pageInfo);
  const iso = SAFETY.datePosted.exec(pageInfo);
  if (ago) {
    const few = ago[2].toLowerCase() === 'few';
    const n = /^\d+$/.test(ago[2]) ? Number(ago[2]) : few ? 3 : 1;
    const unit = ago[4].toLowerCase();
    ageUnitDays = Math.max(1, UNIT_DAYS[unit]);
    ageDays = n * UNIT_DAYS[unit];
    const word = ({ min: 'minute', hr: 'hour' } as Record<string, string>)[unit] ?? unit;
    postedText = `Posted ${few ? 'a few' : n}${ago[3] ? '+' : ''} ${word}${few || n !== 1 || ago[3] ? 's' : ''} ago`;
  } else if (justNow) {
    ageDays = 0;
    ageUnitDays = 1;
    postedText = `Posted ${(justNow[1] ?? justNow[2]).toLowerCase()}`;
  } else if (iso) {
    const t = Date.parse(iso[1]);
    if (!Number.isNaN(t)) {
      ageDays = Math.max(0, Math.floor((now - t) / DAY));
      ageUnitDays = 1;
      postedText = `Posted ${ageDays === 0 ? 'today' : `${ageDays} day${ageDays === 1 ? '' : 's'} ago`}`;
    }
  }

  let applicants: number | null = null;
  let applicantsText: string | null = null;
  const a1 = SAFETY.applicants[0].exec(pageInfo);
  const a2 = a1 ? null : SAFETY.applicants[1].exec(pageInfo);
  if (a1) {
    applicants = num(a1[2]);
    applicantsText = a1[1] ? `Over ${applicants} applicants` : `${applicants}${a1[3] ? '+' : ''} applicants`;
  } else if (a2) {
    applicants = num(a2[1]);
    applicantsText = `${applicants}${a2[2] ? '+' : ''} applicants`;
  }

  return { ageDays, ageUnitDays, postedText, applicants, applicantsText, reposted: SAFETY.reposted.test(pageInfo) };
}

export const FRESHNESS_LABEL: Record<FreshnessLabel, string> = {
  fresh: 'Fresh',
  ageing: 'Ageing',
  ghost: 'Possible ghost job',
  unknown: 'Unknown age',
};

/** "Posted 1 month ago · Over 100 applicants · Reposted" */
export function freshnessText(f: Freshness): string {
  const parts = [f.postedText ?? 'Posting date not shown'];
  if (f.applicantsText) parts.push(f.applicantsText);
  if (f.reposted) parts.push('Reposted');
  return parts.join(' · ');
}

export const freshnessLine = (f: Freshness) => `🕒 ${freshnessText(f)}`;

export const RISK_LABEL: Record<RiskLevel, string> = { ok: 'OK', caution: 'Caution', high: 'High risk' };

// ───────────────────────────── main ─────────────────────────────

export function checkSafety(input: SafetyInput): SafetyResult {
  const now = input.now ?? Date.now();
  const text = input.text ?? '';
  const pageInfo = input.pageInfo ?? '';
  const both = `${pageInfo}\n${text}`;
  const flags: SafetyFlag[] = [];

  // 1–2, 3 (unlimited pay): pattern rules
  for (const rule of SAFETY.rules) {
    const m = firstMatch(text, rule.patterns, rule.negatable);
    if (m) flags.push({ id: rule.id, category: rule.category, message: rule.message.replace('{m}', snip(m)) });
  }

  // 3. salary
  flags.push(...salaryFlags(input, `${input.title ?? ''}\n${text}`));

  // 4. expired
  const exp = firstMatch(both, SAFETY.expired);
  const validThrough = SAFETY.validThrough.exec(pageInfo);
  if (exp) {
    flags.push({ id: 'expired', category: 'expired', message: `Possibly closed — the page says "${snip(exp)}"` });
  } else if (validThrough && Date.parse(validThrough[1]) + DAY < now) {
    flags.push({ id: 'expired', category: 'expired', message: `Possibly closed — the listing was valid until ${validThrough[1]}` });
  }

  // 5. low quality
  const body = text.trim();
  if (body.length < T.minDescriptionChars) {
    flags.push({ id: 'short', category: 'quality', message: `Very short description (${body.length} characters) — few real details` });
  }
  if (input.skillsFound === 0) {
    flags.push({ id: 'no-skills', category: 'quality', message: 'No specific skills or tools mentioned' });
  }
  if (!input.company?.trim()) {
    flags.push({ id: 'no-company', category: 'quality', message: 'Company name missing' });
  }
  const letters = body.replace(/[^A-Za-z]/g, '');
  const caps = letters.replace(/[^A-Z]/g, '').length;
  const bangs = (body.match(/!/g) ?? []).length;
  if ((letters.length >= T.capsMinLetters && caps / letters.length > T.capsRatio) || /!{3,}/.test(body) || bangs > T.maxExclamations) {
    flags.push({ id: 'shouting', category: 'quality', message: 'Lots of CAPITALS or "!!!" — typical of low-quality posts' });
  }
  const urgency = [...body.matchAll(new RegExp(SAFETY.urgency.source, 'gi'))].map((m) => m[0].toLowerCase());
  if (urgency.length >= T.urgencyCount) {
    flags.push({ id: 'urgency', category: 'quality', message: `Heavy urgency wording (${[...new Set(urgency)].slice(0, 3).join(', ')})` });
  }

  // 6–9. ghost job / repost
  const f = parseFreshness(pageInfo, now);
  const talentHit = firstMatch(text, SAFETY.talentPool);
  const seenRepost = input.repostFirstSeen != null;
  if (f.ageDays !== null && f.ageDays > T.ghostDays) {
    flags.push({ id: 'old-post', category: 'ghost', message: `${f.postedText} — over ${T.ghostDays} days old, possibly no longer hiring` });
  }
  if (seenRepost) {
    const d = new Date(input.repostFirstSeen!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    flags.push({ id: 'reposted-seen', category: 'ghost', message: `Possibly reposted — you first saw this on ${d}` });
  } else if (f.reposted) {
    flags.push({ id: 'reposted', category: 'ghost', message: 'Marked "Reposted" — possibly the same opening listed again' });
  }
  if (talentHit) {
    flags.push({ id: 'talent-pool', category: 'ghost', message: `Talent-pool wording ("${snip(talentHit)}") — possibly not a current opening` });
  }

  const reposted = f.reposted || seenRepost;
  const label: FreshnessLabel =
    (f.ageDays !== null && f.ageDays > T.ghostDays) || reposted || !!talentHit
      ? 'ghost'
      : (f.ageDays !== null && f.ageDays > T.freshDays) || (f.applicants ?? 0) >= T.highApplicants
        ? 'ageing'
        : f.ageDays !== null
          ? 'fresh'
          : 'unknown';

  const level: RiskLevel =
    flags.some((x) => x.category === 'fee') || flags.length >= T.highFlags
      ? 'high'
      : flags.length >= T.cautionFlags
        ? 'caution'
        : 'ok';

  return { level, flags, freshness: { ...f, reposted, talentPool: !!talentHit, label } };
}

/** "✅ No red flags" / "⚠️ 2 possible red flags" / "🚩 High risk (4)" */
export function safetyBadge(level: RiskLevel, count: number): string {
  if (level === 'high') return `🚩 High risk (${count})`;
  if (level === 'caution') return `⚠️ ${count} possible red flag${count === 1 ? '' : 's'}`;
  return '✅ No red flags';
}
