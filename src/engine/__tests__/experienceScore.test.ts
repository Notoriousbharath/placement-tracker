import { describe, expect, it } from 'vitest';
import { parseExperience } from '../experience';
import { rankLearnNext } from '../learn';
import { computeScore, verdictFor } from '../score';
import { SKILLS } from '../skills';
import { analyze, profileWith, req } from './helpers';

describe('parseExperience', () => {
  const cases: [string, number | null, number | null][] = [
    ['3-5 years of experience in Java', 3, 5],
    ['4+ yrs experience in React', 4, null],
    ['Minimum 3 years of experience', 3, null],
    ['At least two years of hands-on experience', 2, null],
    ['Experience: 3 - 5 Years', 3, 5],
    ['We have been in business for 25 years. Looking for 2+ years of experience.', 2, null],
    ['5+ years overall experience with 2+ years in React', 5, null],
    ['Freshers welcome!', 0, 1],
    ['A 4-year degree in Computer Science.', null, null],
    ['Great culture, free lunch.', null, null],
    ['(3-6) yrs', 3, 6],
  ];
  for (const [text, min, max] of cases) {
    it(text, () => {
      const e = parseExperience(text);
      expect(e.min).toBe(min);
      expect(e.max).toBe(max);
    });
  }
});

describe('scoring', () => {
  it('85% coverage + 15% experience fit', () => {
    // java have (1), kubernetes missing (1), docker preferred missing (0.4) → 1/2.4
    const r = analyze('Requirements: Java, Kubernetes.\nNice to have: Docker.', profileWith(['java']));
    expect(r.coverage).toBeCloseTo(1 / 2.4);
    expect(r.experienceFit).toBe(1);
    expect(r.score).toBe(Math.round(100 * (0.85 * (1 / 2.4) + 0.15)));
    expect(r.verdict).toBe('almost');
  });
  it('partial = half credit', () => {
    const r = analyze('PostgreSQL required.', profileWith(['supabase']));
    expect(r.coverage).toBe(0.5);
  });
  it('experience fit is capped at 1 and scales down', () => {
    expect(analyze('Java. 2+ years of experience.', profileWith(['java'], 5)).score).toBe(100);
    expect(analyze('Java. 6+ years of experience.', profileWith(['java'], 3)).experienceFit).toBe(0.5);
  });
  it('verdict thresholds', () => {
    expect(verdictFor(75)).toBe('ready');
    expect(verdictFor(74)).toBe('almost');
    expect(verdictFor(50)).toBe('almost');
    expect(verdictFor(49)).toBe('notyet');
    expect(computeScore(1, 1)).toBe(100);
  });
});

describe('custom skills', () => {
  const keycloak = { id: 'custom:keycloak', name: 'Keycloak', aliases: ['Red Hat SSO'] };
  it('are matched and removed from "other tech"', () => {
    const text = 'Experience with Keycloak and Spring Boot.';
    const before = analyze(text, profileWith([]));
    expect(before.otherTech).toContain('Keycloak');
    const after = analyze(text, profileWith(['custom:keycloak']), [keycloak]);
    expect(req(after, 'custom:keycloak')?.status).toBe('have');
    expect(after.otherTech).not.toContain('Keycloak');
  });
});

describe('unknown tech detector', () => {
  it('ignores locations, benefits and people', () => {
    const r = analyze(
      'Location: Hyderabad. We offer Health Insurance and ESOPs. You will report to Priya Sharma. Java required.',
    );
    expect(r.otherTech).toEqual([]);
  });
  it('drops the reported false positives: FinTech, Southeast, POS, Braintrust', () => {
    const r = analyze(
      'We are a leading FinTech in Southeast Asia, partnering with Braintrust. You will build POS integrations with Java and Keycloak.',
    );
    expect(r.otherTech).toEqual(['Keycloak']);
  });
  it('structural rules (not just stopwords): domain "…Tech", multi-word proper nouns, acronyms without tech context', () => {
    expect(analyze('A SpaceTech startup. Java required.').otherTech).toEqual([]);
    expect(analyze('We are expanding to Contoso Region with Java.').otherTech).toEqual([]);
    expect(analyze('We follow QRS guidelines for every release. Java required.').otherTech).toEqual([]);
    expect(analyze('Experience with QRS and Java.').otherTech).toEqual(['QRS']);
  });
  it('finds acronyms, versioned and camel-case tools', () => {
    const r = analyze('Experience with SOAP, LDAP, Log4j and SonarQube alongside Java.');
    expect(r.otherTech).toEqual(expect.arrayContaining(['SOAP', 'LDAP', 'Log4j']));
  });
});

describe('learn next ranking', () => {
  it('required = 2, preferred = 1, rejected ignored', () => {
    const tip = 't';
    const ranked = rankLearnNext([
      { status: 'Applied', missing: [{ key: 'docker', name: 'Docker', importance: 'required', tip }] },
      { status: 'Saved', missing: [{ key: 'docker', name: 'Docker', importance: 'preferred', tip }, { key: 'aws', name: 'AWS', importance: 'required', tip }] },
      { status: 'Rejected', missing: [{ key: 'aws', name: 'AWS', importance: 'required', tip }, { key: 'aws2', name: 'X', importance: 'required', tip }] },
    ]);
    expect(ranked.map((x) => [x.key, x.points])).toEqual([
      ['docker', 3],
      ['aws', 2],
    ]);
  });
});

describe('dictionary', () => {
  it('has 150+ skills with unique ids and tips', () => {
    expect(SKILLS.length).toBeGreaterThanOrEqual(150);
    expect(new Set(SKILLS.map((s) => s.id)).size).toBe(SKILLS.length);
    for (const s of SKILLS) expect(s.tip.length, s.id).toBeGreaterThan(10);
  });
  it('related ids all exist', () => {
    const ids = new Set(SKILLS.map((s) => s.id));
    for (const s of SKILLS) for (const r of [...s.related, ...(s.implies ?? [])]) expect(ids.has(r), `${s.id} → ${r}`).toBe(true);
  });
});
