import { describe, expect, it } from 'vitest';
import { analyzeJob } from '../index';
import { applyGuards, computeScore, hasExperienceGap } from '../score';
import { GOOGLE_STAFF } from './fixtures/jds';
import { profileWith } from './helpers';

describe('experience gap cap', () => {
  // All skills matched → coverage 1. Only experience differs.
  const jd = (years: number) => `Requirements: Java, Spring Boot. ${years}+ years of experience.`;
  const me = (years: number) => profileWith(['java', 'spring-boot'], years);

  it('8+ yrs asked, 3 yrs → capped at 49 and "Not yet", with a note', () => {
    const r = analyzeJob({ text: jd(8) }, me(3));
    const uncapped = computeScore(1, 3 / 8); // 85 + 15*0.375 = 90.6 → 91
    expect(uncapped).toBe(91);
    expect(r.score).toBe(49);
    expect(r.verdict).toBe('notyet');
    expect(r.warnings).toContainEqual({ kind: 'experience-gap', message: 'Experience gap: needs 8+ yrs, you have 3' });
  });

  it('exactly 60% of the minimum is not a gap (5 yrs asked, 3 yrs)', () => {
    expect(hasExperienceGap(3, 5)).toBe(false);
    const r = analyzeJob({ text: jd(5) }, me(3));
    expect(r.score).toBe(computeScore(1, 3 / 5)); // 85 + 9 = 94 — 85/15 formula unchanged
    expect(r.verdict).toBe('ready');
    expect(r.warnings).toEqual([]);
  });

  it('just below 60% is a gap (5 yrs asked, 2.9 yrs)', () => {
    expect(hasExperienceGap(2.9, 5)).toBe(true);
    expect(analyzeJob({ text: jd(5) }, me(2.9)).score).toBe(49);
  });

  it('a low score is not raised by the cap', () => {
    const r = analyzeJob({ text: 'Requirements: Kotlin, Go, Rust. 10+ years of experience.' }, me(3));
    expect(r.score).toBeLessThan(49);
    expect(r.verdict).toBe('notyet');
  });

  it('no experience requirement or 0 years → no gap', () => {
    expect(hasExperienceGap(0, null)).toBe(false);
    expect(hasExperienceGap(0, 0)).toBe(false);
    expect(analyzeJob({ text: 'Java, Spring Boot.' }, me(0)).warnings).toEqual([]);
  });
});

describe('seniority mismatch', () => {
  const me = (years: number) => profileWith(['java'], years);

  it.each(['Staff Software Engineer', 'Principal Engineer', 'Tech Lead - Java', 'Solutions Architect', 'Senior Manager, Engineering'])(
    '"%s" with 3 yrs → warning',
    (title) => {
      const r = analyzeJob({ title, text: 'Java.' }, me(3));
      expect(r.warnings.map((w) => w.kind)).toContain('seniority');
    },
  );

  it('message names the level', () => {
    expect(applyGuards(80, 3, null, 'Staff Software Engineer').warnings).toEqual([
      { kind: 'seniority', message: 'Seniority mismatch: Staff-level role, you have 3 yrs' },
    ]);
  });

  it('no warning with 6+ years, for non-senior titles, or for words like "Leading"/"Senior Engineer"', () => {
    expect(analyzeJob({ title: 'Staff Engineer', text: 'Java.' }, me(6)).warnings).toEqual([]);
    expect(analyzeJob({ title: 'Software Engineer II', text: 'Java.' }, me(3)).warnings).toEqual([]);
    expect(analyzeJob({ title: 'Senior Software Engineer', text: 'Java.' }, me(3)).warnings).toEqual([]);
    expect(analyzeJob({ title: 'Engineer at a Leading Bank', text: 'Java.' }, me(3)).warnings).toEqual([]);
  });

  it('seniority alone does not change the score', () => {
    const plain = analyzeJob({ title: 'Software Engineer', text: 'Java.' }, me(3));
    const staff = analyzeJob({ title: 'Staff Software Engineer', text: 'Java.' }, me(3));
    expect(staff.score).toBe(plain.score);
  });
});

describe('Google Staff JD (real-world false positives)', () => {
  const r = analyzeJob(GOOGLE_STAFF, profileWith(['java', 'typescript', 'react'], 3));

  it('8+ years vs 3 → "Not yet" with experience gap and seniority warnings', () => {
    expect(r.experience.min).toBe(8);
    expect(r.score).toBeLessThanOrEqual(49);
    expect(r.verdict).toBe('notyet');
    expect(r.warnings.map((w) => w.message)).toEqual([
      'Experience gap: needs 8+ yrs, you have 3',
      'Seniority mismatch: Staff-level role, you have 3 yrs',
    ]);
  });

  it('"Canada.Minimum qualifications:" is split, so the heading is recognised', () => {
    expect(r.requirements.find((x) => x.key === 'typescript')?.importance).toBe('preferred');
    expect(r.requirements.find((x) => x.key === 'group:backend-lang')?.importance).toBe('required');
  });

  it('drops places, plain English words and Google product names', () => {
    for (const bad of [
      'Waterloo', 'Canada', 'Canada.Minimum', 'Minimum', 'Content', 'Chat', 'Subresource', 'Google',
      'Google Chat', 'Google Chat.', 'Google Chat Client-Side', 'Google DeepMind', 'DeepMind', 'Client-Side', 'ON',
    ]) {
      expect(r.otherTech, bad).not.toContain(bad);
    }
  });

  it('keeps real tech terms', () => {
    expect(r.otherTech).toEqual(expect.arrayContaining(['E2EE', 'KMS', 'Keycloak', 'Langfuse', 'Apache Camel']));
  });

  it('a vendor term at the end of a sentence has no trailing period and does not swallow the next word', () => {
    const t = analyzeJob({ text: 'Experience with Keycloak or Apache Camel. Experience with Java is required.' }, profileWith([]));
    expect(t.otherTech).toContain('Apache Camel');
    expect(t.otherTech.some((x) => /Camel\.|Camel Experience/.test(x))).toBe(false);
  });

  it('known dev products from product companies are still reported', () => {
    const t = analyzeJob({ text: 'Experience with Google Dataflow, Amazon Kinesis and Microsoft Fabric alongside Java.' }, profileWith([]));
    expect(t.otherTech).toEqual(expect.arrayContaining(['Google Dataflow', 'Amazon Kinesis', 'Microsoft Fabric']));
  });
});
