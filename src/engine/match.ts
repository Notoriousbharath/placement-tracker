import { GROUPS, GROUP_BY_ID } from './groups';
import { PHRASES } from './phrases';
import { compilePlainAlias, globalize } from './regex';
import { segmentAt, type Segment } from './sections';
import { SKILLS } from './skills';
import type { CustomSkill, Importance, MatchStatus, Profile, Requirement, Skill } from './types';

export interface Occurrence {
  key: string; // skill id, or "group:<id>" for phrase rules that target a group
  start: number;
  end: number;
  source: 'dictionary' | 'phrase';
}

export interface Cluster {
  groupId: string;
  members: string[];
  occIdx: number[];
  start: number;
  end: number;
}

// ───────────────────────────── Dictionary ─────────────────────────────

export function customToSkill(c: CustomSkill): Skill {
  const aliases = [c.name, ...c.aliases].map(compilePlainAlias).filter((r): r is RegExp => r !== null);
  return {
    id: c.id,
    name: c.name,
    category: 'Custom',
    aliases,
    related: [],
    tip: `Read the official ${c.name} docs and use it in a small project so you can talk about it confidently in interviews.`,
  };
}

/** Dictionary skills + the user's custom skills. */
export function buildDictionary(custom: CustomSkill[] = []): Skill[] {
  return [...SKILLS, ...custom.map(customToSkill)];
}

const globalCache = new WeakMap<RegExp, RegExp>();
const g = (re: RegExp) => {
  let out = globalCache.get(re);
  if (!out) {
    out = globalize(re);
    globalCache.set(re, out);
  }
  out.lastIndex = 0;
  return out;
};

// ───────────────────────────── Occurrences ─────────────────────────────

/**
 * Find every alias match. When a match lies completely inside a strictly longer match of a
 * different skill ("React" in "React Native", "Java" in "Java EE"), the shorter one is dropped.
 */
export function findOccurrences(text: string, dictionary: Skill[]): Occurrence[] {
  const raw: Occurrence[] = [];
  for (const sk of dictionary) {
    for (const re of sk.aliases) {
      for (const m of text.matchAll(g(re))) {
        if (!m[0].trim()) continue;
        raw.push({ key: sk.id, start: m.index!, end: m.index! + m[0].length, source: 'dictionary' });
      }
    }
  }
  raw.sort((a, b) => a.start - b.start || b.end - a.end);

  const kept = raw.filter(
    (m) =>
      !raw.some(
        (n) => n.key !== m.key && n.start <= m.start && n.end >= m.end && n.end - n.start > m.end - m.start,
      ),
  );
  // Collapse duplicate/overlapping matches of the same skill.
  const out: Occurrence[] = [];
  for (const m of kept) {
    const prev = out.findLast((o) => o.key === m.key);
    if (prev && m.start < prev.end) {
      prev.end = Math.max(prev.end, m.end);
      continue;
    }
    out.push({ ...m });
  }
  return out.sort((a, b) => a.start - b.start);
}

export function findPhraseOccurrences(text: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const rule of PHRASES) {
    for (const re of rule.patterns) {
      for (const m of text.matchAll(g(re))) {
        out.push({ key: rule.target, start: m.index!, end: m.index! + m[0].length, source: 'phrase' });
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

// ───────────────────────────── "Any one of" clusters ─────────────────────────────

const SEP_ONLY = /^[\s,/|&()]*(?:\b(?:or|and|and\/or|as\s+well\s+as|plus)\b[\s,/|&()]*)?$/i;
const OR_SEP = /\/|\||\bor\b/i;
const TRIGGER_BEFORE =
  /\b(?:any|either|one\s+(?:or\s+more\s+)?of|at\s+least\s+one|such\s+as|like|e\.g\.?|eg|for\s+example|including|i\.e\.?|similar\s+to|alternatives?|equivalents?)\b[^.\n]{0,60}$/i;
const TRIGGER_AFTER = /^[\s,)]*(?:or\s+(?:similar|equivalent|other|any|related)|etc\b|and\s+(?:the\s+)?like|\(any\b|or\s+a\s+similar)/i;

/**
 * Detect lists of interchangeable skills written as alternatives: "AWS/Azure/GCP",
 * "Jenkins or GitHub Actions", "a framework such as React, Angular or Vue".
 */
export function findClusters(text: string, occ: Occurrence[]): Cluster[] {
  const clusters: Cluster[] = [];
  const used = new Set<number>();

  for (const group of GROUPS) {
    const idxs = occ.map((o, i) => (group.members.includes(o.key) ? i : -1)).filter((i) => i >= 0);
    let run: number[] = [];
    let seps: string[] = [];

    const flush = () => {
      const keys = [...new Set(run.map((i) => occ[i].key))];
      if (run.length >= 2 && keys.length >= 2 && !run.every((i) => used.has(i))) {
        const first = occ[run[0]];
        const last = occ[run[run.length - 1]];
        const lineStart = text.lastIndexOf('\n', first.start - 1) + 1;
        const before = text.slice(Math.max(lineStart, first.start - 80), first.start);
        const after = text.slice(last.end, last.end + 30);
        const anyOf = seps.some((s) => OR_SEP.test(s)) || TRIGGER_BEFORE.test(before) || TRIGGER_AFTER.test(after);
        if (anyOf) {
          clusters.push({ groupId: group.id, members: keys, occIdx: [...run], start: first.start, end: last.end });
          run.forEach((i) => used.add(i));
        }
      }
      run = [];
      seps = [];
    };

    for (const idx of idxs) {
      if (!run.length) {
        run = [idx];
        continue;
      }
      const prev = occ[run[run.length - 1]];
      const cur = occ[idx];
      if (cur.start < prev.end) continue;
      let between = text.slice(prev.end, cur.start);
      // Ignore other skills sitting between the alternatives, e.g. "AWS (EC2, S3) or Azure".
      if (between.length <= 60) {
        for (const o of occ) {
          if (o.start >= prev.end && o.end <= cur.start) {
            between = between.slice(0, o.start - prev.end) + ' '.repeat(o.end - o.start) + between.slice(o.end - prev.end);
          }
        }
      }
      if (between.length <= 60 && SEP_ONLY.test(between) && !between.includes('\n')) {
        run.push(idx);
        seps.push(between);
      } else {
        flush();
        run = [idx];
      }
    }
    flush();
  }
  return clusters;
}

// ───────────────────────────── Requirements & status ─────────────────────────────

const rank = (i: Importance) => (i === 'required' ? 2 : 1);

interface Draft {
  key: string;
  kind: 'skill' | 'group';
  importance: Importance;
  firstIndex: number;
  /** Members from phrase rules ("cloud platforms" → all clouds). */
  members: Set<string>;
  /** Members the JD explicitly listed as alternatives ("Redux or Zustand"); these win. */
  listed: Set<string>;
}

export function buildRelatedMap(dictionary: Skill[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!map.has(a)) map.set(a, new Set());
    map.get(a)!.add(b);
  };
  for (const sk of dictionary) {
    for (const r of sk.related) {
      link(sk.id, r);
      link(r, sk.id);
    }
  }
  return map;
}

export interface BuildOptions {
  text: string;
  segments: Segment[];
  occurrences: Occurrence[];
  phraseOccurrences: Occurrence[];
  clusters: Cluster[];
  dictionary: Skill[];
  profile: Profile;
}

export function buildRequirements(o: BuildOptions): Requirement[] {
  const byId = new Map(o.dictionary.map((s) => [s.id, s]));
  const importanceAt = (idx: number): Importance => segmentAt(o.segments, idx)?.importance ?? 'required';
  const drafts = new Map<string, Draft>();

  const add = (
    key: string,
    kind: Draft['kind'],
    importance: Importance,
    index: number,
    members: string[] = [],
    listed: string[] = [],
  ) => {
    if (kind === 'skill' && !byId.has(key)) return;
    let d = drafts.get(key);
    if (!d) {
      d = { key, kind, importance, firstIndex: index, members: new Set(), listed: new Set() };
      drafts.set(key, d);
    }
    if (rank(importance) > rank(d.importance)) d.importance = importance;
    d.firstIndex = Math.min(d.firstIndex, index);
    members.forEach((m) => d.members.add(m));
    listed.forEach((m) => d.listed.add(m));
  };
  const groupMembers = (d: Draft) => [...(d.listed.size ? d.listed : d.members)];

  const consumed = new Set(o.clusters.flatMap((c) => c.occIdx));
  o.occurrences.forEach((occ, i) => {
    if (!consumed.has(i)) add(occ.key, 'skill', importanceAt(occ.start), occ.start);
  });
  for (const c of o.clusters) {
    const imp = c.occIdx.some((i) => importanceAt(o.occurrences[i].start) === 'required') ? 'required' : 'preferred';
    add(`group:${c.groupId}`, 'group', imp, c.start, [], c.members);
  }
  for (const p of o.phraseOccurrences) {
    if (p.key.startsWith('group:')) {
      const grp = GROUP_BY_ID[p.key.slice(6)];
      if (grp) add(p.key, 'group', importanceAt(p.start), p.start, grp.members);
    } else {
      add(p.key, 'skill', importanceAt(p.start), p.start);
    }
  }

  // Implied skills (React Query ⇒ React, Spring Data JPA ⇒ JPA, ...).
  const queue = [...drafts.values()].filter((d) => d.kind === 'skill');
  while (queue.length) {
    const d = queue.shift()!;
    for (const imp of byId.get(d.key)?.implies ?? []) {
      const existed = drafts.get(imp);
      const before = existed?.importance;
      add(imp, 'skill', d.importance, d.firstIndex);
      const now = drafts.get(imp);
      if (now && (!existed || before !== now.importance)) queue.push(now);
    }
  }

  // A group is redundant if one of its members is already individually required at least as strongly.
  for (const d of [...drafts.values()]) {
    if (d.kind !== 'group') continue;
    const redundant = groupMembers(d).some((m) => {
      const md = drafts.get(m);
      return md && rank(md.importance) >= rank(d.importance);
    });
    if (redundant) drafts.delete(d.key);
  }

  const has = new Set(o.profile.skills);
  const related = buildRelatedMap(o.dictionary);
  const nameOf = (id: string) => byId.get(id)?.name ?? id;

  const statusOf = (id: string): { status: MatchStatus; via?: string } => {
    if (has.has(id)) return { status: 'have' };
    for (const r of related.get(id) ?? []) if (has.has(r)) return { status: 'partial', via: nameOf(r) };
    return { status: 'missing' };
  };

  const reqs: Requirement[] = [];
  for (const d of drafts.values()) {
    if (d.kind === 'skill') {
      const sk = byId.get(d.key)!;
      const st = statusOf(d.key);
      reqs.push({
        key: d.key,
        kind: 'skill',
        name: sk.name,
        category: sk.category,
        importance: d.importance,
        status: st.status,
        via: st.via,
        tip: sk.tip,
        firstIndex: d.firstIndex,
      });
    } else {
      const grp = GROUP_BY_ID[d.key.slice(6)];
      const members = groupMembers(d).filter((m) => byId.has(m));
      const owned = members.find((m) => has.has(m));
      let status: MatchStatus = 'missing';
      let via: string | undefined;
      let suggestion = members[0];
      if (owned) status = 'have';
      else {
        for (const m of members) {
          const st = statusOf(m);
          if (st.status === 'partial') {
            status = 'partial';
            via = st.via;
            suggestion = m;
            break;
          }
        }
      }
      const memberNames = members.map(nameOf);
      const orList = (names: string[]) =>
        names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
      const name =
        members.length <= 4
          ? `${orList(memberNames)} (any one)`
          : `${grp.name} (any one: ${memberNames.slice(0, 3).join(', ')}…)`;
      const sug = byId.get(suggestion);
      reqs.push({
        key: d.key,
        kind: 'group',
        name,
        category: 'Group',
        importance: d.importance,
        status,
        via,
        members,
        satisfiedBy: owned ? nameOf(owned) : undefined,
        tip: sug
          ? via
            ? `Pick one — ${sug.name} is closest to your ${via} experience. ${sug.tip}`
            : `Pick any one, e.g. ${sug.name}. ${sug.tip}`
          : `Learn any one ${grp.name.toLowerCase()}.`,
        firstIndex: d.firstIndex,
      });
    }
  }
  return reqs.sort((a, b) => a.firstIndex - b.firstIndex);
}
