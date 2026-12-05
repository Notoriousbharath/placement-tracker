import { experienceFit, parseExperience } from './experience';
import { buildLearnList } from './learn';
import {
  buildDictionary,
  buildRequirements,
  findClusters,
  findOccurrences,
  findPhraseOccurrences,
} from './match';
import { applyGuards, computeScore, skillCoverage } from './score';
import { normalizeText, segmentText } from './sections';
import type { AnalysisResult, CustomSkill, JobInput, Profile } from './types';
import { detectUnknownTech } from './unknownTech';

export * from './types';
export { SKILLS, SKILL_BY_ID } from './skills';
export { GROUPS } from './groups';
export { VERDICT_LABEL, verdictFor, hasExperienceGap } from './score';
export { rankLearnNext, type LearnRank, type MissingSkillRef } from './learn';
export { buildDictionary } from './match';
export { parseExperience } from './experience';
export * from './safety';

/** Bump when matching logic changes so saved jobs get re-scored automatically. */
export const ENGINE_VERSION = 3;

/**
 * Analyse a job description against the user's profile. Pure function: no chrome APIs,
 * no network, deterministic.
 */
export function analyzeJob(input: JobInput, profile: Profile, custom: CustomSkill[] = []): AnalysisResult {
  const text = normalizeText([input.title?.trim(), input.text].filter(Boolean).join('\n\n'));
  const segments = segmentText(text);
  const dictionary = buildDictionary(custom);

  const occurrences = findOccurrences(text, dictionary);
  const phraseOccurrences = findPhraseOccurrences(text);
  const clusters = findClusters(text, occurrences);
  const requirements = buildRequirements({
    text,
    segments,
    occurrences,
    phraseOccurrences,
    clusters,
    dictionary,
    profile,
  });

  const experience = parseExperience(text);
  const expFit = experienceFit(profile.years, experience);
  const coverage = skillCoverage(requirements);
  const guarded = applyGuards(computeScore(coverage, expFit), profile.years, experience.min, input.title);

  const otherTech = detectUnknownTech(text, {
    knownSpans: [...occurrences, ...phraseOccurrences].map((o) => [o.start, o.end] as [number, number]),
    aliases: dictionary.flatMap((s) => s.aliases),
    exclude: [input.company ?? ''],
    segments,
  });

  return {
    score: guarded.score,
    verdict: guarded.verdict,
    warnings: guarded.warnings,
    coverage,
    experienceFit: expFit,
    experience,
    userYears: profile.years,
    requirements,
    have: requirements.filter((r) => r.status === 'have'),
    partial: requirements.filter((r) => r.status === 'partial'),
    missingRequired: requirements.filter((r) => r.status === 'missing' && r.importance === 'required'),
    missingPreferred: requirements.filter((r) => r.status === 'missing' && r.importance === 'preferred'),
    learn: buildLearnList(requirements),
    otherTech,
  };
}
