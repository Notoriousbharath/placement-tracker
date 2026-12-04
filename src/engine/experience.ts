import type { ExperienceReq } from './types';

const WORD_NUM: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, fifteen: 15,
};
const NUM = String.raw`(\d{1,2}(?:\.\d)?|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen)`;
const UNIT = String.raw`(?:years?|yrs?\.?|yr\.?)`;

// "3-5 years", "3 to 5 yrs", "3+ - 5 years", "(3-5) years"
const RANGE = new RegExp(String.raw`\(?${NUM}\s*\+?\s*(?:-|to|–)\s*${NUM}\s*\)?\s*\+?\s*${UNIT}`, 'gi');
// "4+ yrs", "minimum 3 years", "at least 2 years", "3 years"
const SINGLE = new RegExp(String.raw`(?:(minimum|min\.?|at\s*least|atleast|over|more\s+than|upto|up\s+to)\s*(?:of\s*)?)?\(?${NUM}\s*\)?\s*(\+|plus|or\s+more|and\s+above)?\s*${UNIT}`, 'gi');

const POSITIVE = /experience|exp\b|expertise|hands[\s-]?on|working|work\s+ex|developing|building|writing|shipping|coding|production|professional|relevant|industry|background|in\s+(?:software|java|react|backend|frontend|full[\s-]?stack|web|it|development)|as\s+an?\s/i;
const NEGATIVE = /founded|since\s|history|in\s+business|years?\s+old|\bage\b|legacy\s+of|established|serving\s+(?:clients|customers)|warranty|degree|bachelor|course|program(?:me)?\s+duration|bond|notice\s+period|contract\s+(?:of|for)|ago\b|anniversary/i;

const toNum = (s: string): number => {
  const w = WORD_NUM[s.toLowerCase()];
  return w !== undefined ? w : parseFloat(s);
};

interface Candidate {
  min: number;
  max: number | null;
  text: string;
  index: number;
}

function hasContext(text: string, start: number, end: number): boolean {
  const before = text.slice(Math.max(0, start - 50), start);
  const after = text.slice(end, end + 70);
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  const lineEndIdx = text.indexOf('\n', end);
  const line = text.slice(lineStart, lineEndIdx === -1 ? text.length : lineEndIdx);
  const around = before + ' ' + after;
  if (NEGATIVE.test(around.slice(Math.max(0, before.length - 30), before.length + 1 + 40))) return false;
  // A line that is basically just "3-5 Years" / "Experience: 3-5 yrs" (Naukri header style)
  if (line.trim().length <= 40) return true;
  return POSITIVE.test(after) || /experience|exp\.?\s*:?\s*$|expertise|minimum|overall|total|years\s+of\s*$/i.test(before);
}

/**
 * Parse the required experience. For ranges we take the minimum ("3-5 years" → 3).
 * When several statements exist ("5+ years overall, 2+ years in React") we take the
 * largest minimum, which is the overall requirement.
 */
export function parseExperience(text: string): ExperienceReq {
  const candidates: Candidate[] = [];
  const taken: [number, number][] = [];

  for (const m of text.matchAll(RANGE)) {
    const start = m.index!;
    const end = start + m[0].length;
    const a = toNum(m[1]);
    const b = toNum(m[2]);
    if (!(a <= b) || b > 40) continue;
    taken.push([start, end]);
    if (!hasContext(text, start, end)) continue;
    candidates.push({ min: a, max: b, text: m[0].trim(), index: start });
  }

  for (const m of text.matchAll(SINGLE)) {
    const start = m.index!;
    const end = start + m[0].length;
    if (taken.some(([s, e]) => start < e && end > s)) continue;
    const n = toNum(m[2]);
    if (!(n >= 0) || n > 30) continue;
    if (!hasContext(text, start, end)) continue;
    const qualifier = (m[1] || '').toLowerCase();
    if (qualifier.startsWith('up')) {
      candidates.push({ min: 0, max: n, text: m[0].trim(), index: start });
    } else {
      candidates.push({ min: n, max: null, text: m[0].trim(), index: start });
    }
  }

  if (/\bfreshers?\b|\bentry[\s-]level\b|\b0\s*-\s*1\s*(?:years?|yrs?)\b/i.test(text) && candidates.length === 0) {
    return { min: 0, max: 1, text: 'Fresher / entry level' };
  }
  if (candidates.length === 0) return { min: null, max: null, text: null };

  const best = candidates.reduce((a, b) => (b.min > a.min ? b : a));
  return { min: best.min, max: best.max, text: best.text };
}

/** Experience fit: user years ÷ required minimum, capped at 1. */
export function experienceFit(userYears: number, req: ExperienceReq): number {
  if (req.min === null || req.min <= 0) return 1;
  return Math.max(0, Math.min(1, userYears / req.min));
}
