export type Category =
  | 'Languages'
  | 'Java & Spring'
  | 'Frontend'
  | 'JS Tooling & Testing'
  | 'Backend & APIs'
  | 'Databases'
  | 'Cloud & DevOps'
  | 'Mobile'
  | 'Data & AI'
  | 'Concepts & Practices'
  | 'Custom';

export interface Skill {
  id: string;
  name: string;
  category: Category;
  /** Compiled, boundary-safe regexes (global flag added at match time). */
  aliases: RegExp[];
  /** Related skills: having one of these gives 50% (partial) credit. Treated symmetrically. */
  related: string[];
  /** Skills that are implicitly required when this one is (e.g. React Query ⇒ React). */
  implies?: string[];
  tip: string;
}

/** A user-defined skill, persisted in storage. Aliases are plain strings (not regexes). */
export interface CustomSkill {
  id: string; // always starts with "custom:"
  name: string;
  aliases: string[];
}

export interface Profile {
  years: number;
  /** Skill ids the user has (dictionary ids and custom ids). */
  skills: string[];
  /** Job Safety Check on/off (default on when missing). */
  safetyCheck?: boolean;
}

export type Importance = 'required' | 'preferred';
export type MatchStatus = 'have' | 'partial' | 'missing';
export type Verdict = 'ready' | 'almost' | 'notyet';

export interface Requirement {
  /** Skill id, or "group:<id>" for an any-one-of group. */
  key: string;
  kind: 'skill' | 'group';
  name: string;
  category: Category | 'Group';
  importance: Importance;
  status: MatchStatus;
  /** For groups: the member skill ids that satisfy the requirement. */
  members?: string[];
  /** For partial matches: the name of the user's skill that gave partial credit. */
  via?: string;
  /** For groups: the name of the member the user has (if any). */
  satisfiedBy?: string;
  tip: string;
  /** Character index of the first mention (used for ordering). */
  firstIndex: number;
}

export interface ExperienceReq {
  min: number | null;
  max: number | null;
  /** The text the number came from, e.g. "3-5 years". */
  text: string | null;
}

export interface LearnItem {
  key: string;
  name: string;
  importance: Importance;
  status: MatchStatus;
  tip: string;
}

export interface AnalysisWarning {
  kind: 'experience-gap' | 'seniority';
  message: string;
}

export interface AnalysisResult {
  score: number; // 0–100
  verdict: Verdict;
  /** Experience gap / seniority mismatch notes. An experience gap also caps the score. */
  warnings: AnalysisWarning[];
  coverage: number; // 0–1
  experienceFit: number; // 0–1
  experience: ExperienceReq;
  userYears: number;
  requirements: Requirement[];
  have: Requirement[];
  partial: Requirement[];
  missingRequired: Requirement[];
  missingPreferred: Requirement[];
  learn: LearnItem[];
  otherTech: string[];
}

export interface JobInput {
  text: string;
  title?: string;
  company?: string;
}
