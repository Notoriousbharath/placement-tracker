import type { Importance } from './types';

/** A sentence-sized chunk of the JD with its importance context. */
export interface Segment {
  start: number;
  end: number;
  text: string;
  importance: Importance;
}

/** Normalise unicode punctuation and bullets so regexes behave predictably. */
export function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[   \t]/g, ' ')
    .replace(/[‐-―−]/g, '-')
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[​-‍﻿]/g, '')
    .replace(/[ ]*[•●▪◦■►▸✓✔➢➤⦿⁃][ ]*/g, '\n- ')
    // Text glued across lines/headings by the page ("Canada.Minimum qualifications"): split it.
    // Requires 3+ lower-case letters after the capital, so "Node.Js"/"ASP.NET"/"Socket.IO" stay intact.
    .replace(/([a-z]{2,})\.([A-Z][a-z]{2,})/g, '$1.\n$2')
    .replace(/[ ]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n');
}

const HEADING_CLEAN = /^[\s\-*#>|:._\d)(]+/;

/** Headings that switch to "preferred" mode. */
const PREFERRED_HEADING =
  /^(?:(?:nice|good|great)[\s-]+to[\s-]+(?:have|know)|preferred|bonus|desired\s+(?:skills|qualifications)|desirable|optional|plus\s+points?|(?:additional|preferred|secondary|optional)\s+(?:skills|qualifications|requirements)|it(?:'s|\s+is|\s+would\s+be)\s+(?:a\s+)?(?:plus|bonus|great)|what\s+would\s+(?:be\s+)?(?:great|nice|a\s+plus|make\s+you\s+stand\s+out)|extra\s+credit|added\s+advantage|brownie\s+points|bonus\s+points|even\s+better|stand\s*out\s+if|you\s+(?:might|may)\s+also\s+have|ideally)/i;

/** Headings that switch (back) to "required" mode. */
const REQUIRED_HEADING =
  /^(?:requirements?|required|must[\s-]*haves?|mandatory|qualifications?|minimum\s+qualifications|basic\s+qualifications|key\s+skills|skills?(?:\s+(?:required|&\s+experience|and\s+experience|needed))?|technical\s+skills|tech(?:nical)?\s+stack|our\s+stack|responsibilities|key\s+responsibilities|roles?\s+(?:and|&)\s+responsibilities|what\s+you(?:'ll|\s+will)\s+(?:do|bring|need)|what\s+we(?:'re|\s+are)\s+looking\s+for|who\s+you\s+are|about\s+you|you\s+(?:have|should\s+have|bring|are)|job\s+(?:description|requirements|summary)|(?:about\s+)?the\s+role|role|your\s+profile|desired\s+(?:candidate\s+)?profile|candidate\s+profile|eligibility|education|experience|primary\s+skills|core\s+skills|requirements?\s+and\s+skills|the\s+ideal\s+candidate|ideal\s+candidate|what\s+you\s+need|essential\s+skills|core\s+competencies)\b/i;

/** Inline cues that make a sentence "preferred". */
const INLINE_PREFERRED =
  /\b(?:is|are|would\s+be|will\s+be|as|be)\s+(?:a\s+|an\s+)?(?:(?:big|huge|great|strong|definite|added)\s+)?(?:plus|bonus|advantage|nice[\s-]+to[\s-]+have)\b|\bnice[\s-]+to[\s-]+have\b|\bgood[\s-]+to[\s-]+have\b|\bpreferred\b|\bpreferably\b|\boptional\b|\bdesirable\b|\bbonus\b|\bplus\s+points?\b|\b(?:an?|added)\s+advantage\b|\bnot\s+(?:mandatory|required|necessary)\b|\bbeneficial\b|\bwould\s+be\s+(?:nice|lovely|great|cool)\b|\bit'?d\s+be\s+(?:nice|lovely|great|cool|awesome)\b|\bideally\b|\bexposure\s+to\b.*\b(?:plus|advantage)\b/i;

/** Inline cues that force "required" even inside a preferred section. */
const INLINE_REQUIRED = /\bmust[\s-]*(?:have|know)\b|\bmandatory\b|\bessential\b|\bmust\s+be\s+(?:proficient|strong|expert)\b/i;

const TAIL = String.raw`(?:\s+(?:skills?|qualifications?|requirements?|experience|technologies|tech|stack|points?))?\s*(?:\([^)]*\))?\s*(?::|-\s|$)`;
const PREFERRED_EXACT = new RegExp(PREFERRED_HEADING.source + TAIL, 'i');
const REQUIRED_EXACT = new RegExp(REQUIRED_HEADING.source + TAIL, 'i');

/**
 * Decide whether a line is a section heading. To avoid treating bullets such as
 * "Experience with Docker" as headings, the heading phrase must either be the whole line,
 * be followed directly by a colon ("Nice to have: Docker"), or the line must be a short
 * line ending in a colon ("Bonus points if you have:").
 */
function headingKind(line: string): Importance | null {
  const cleaned = line.replace(HEADING_CLEAN, '').replace(/[*_#]+/g, '').trim();
  if (!cleaned) return null;
  const words = cleaned.split(/\s+/).length;
  const shortColonLine = /:\s*$/.test(cleaned) && words <= 8;

  // "Desired Candidate Profile" (Naukri) is required, despite the word "desired".
  if (/^desired\s+candidate\s+profile/i.test(cleaned)) return 'required';
  if (PREFERRED_EXACT.test(cleaned) || (shortColonLine && PREFERRED_HEADING.test(cleaned))) return 'preferred';
  if (REQUIRED_EXACT.test(cleaned) || (shortColonLine && REQUIRED_HEADING.test(cleaned))) return 'required';
  return null;
}

/**
 * Split text into sentence segments, each tagged required/preferred based on the heading it
 * falls under plus inline cues like "is a plus".
 */
export function segmentText(text: string): Segment[] {
  const segments: Segment[] = [];
  let mode: Importance = 'required';
  let pos = 0;
  for (const line of text.split('\n')) {
    const lineStart = pos;
    pos += line.length + 1;
    if (!line.trim()) continue;

    const kind = headingKind(line);
    if (kind) mode = kind;

    for (const p of splitSentences(line)) {
      let importance: Importance = mode;
      if (INLINE_PREFERRED.test(p.text) && !INLINE_REQUIRED.test(p.text)) importance = 'preferred';
      else if (mode === 'preferred' && INLINE_REQUIRED.test(p.text)) importance = 'required';
      segments.push({
        start: lineStart + p.start,
        end: lineStart + p.end,
        text: p.text,
        importance,
      });
    }
  }
  return segments;
}

/** Sentence splitter that doesn't break on "Node.js", "e.g.", "i.e.", version numbers. */
function splitSentences(line: string): { start: number; end: number; text: string }[] {
  const out: { start: number; end: number; text: string }[] = [];
  const boundary = /(?<!\b(?:e\.g|i\.e|etc|vs|incl|approx|Sr|Jr|Mr|Ms|Dr|No))[.!?;]+(?=\s+[A-Z(\-"]|\s*$)/g;
  let last = 0;
  for (const m of line.matchAll(boundary)) {
    const end = m.index! + m[0].length;
    out.push({ start: last, end, text: line.slice(last, end) });
    last = end;
  }
  if (last < line.length) out.push({ start: last, end: line.length, text: line.slice(last) });
  return out.filter((p) => p.text.trim().length > 0);
}

/** Find the segment containing a character index (binary search). */
export function segmentAt(segments: Segment[], index: number): Segment | undefined {
  let lo = 0;
  let hi = segments.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const sg = segments[mid];
    if (index < sg.start) hi = mid - 1;
    else if (index >= sg.end) lo = mid + 1;
    else return sg;
  }
  return undefined;
}
