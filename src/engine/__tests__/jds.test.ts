import { describe, expect, it } from 'vitest';
import { analyzeJob } from '../index';
import { DEFAULT_PROFILE } from '../../storage/defaults';
import { FULL_STACK, JAVA_BACKEND, NAUKRI_KEY_SKILLS, REACT_FRONTEND, UNUSUAL_WORDING } from './fixtures/jds';
import { keys, req } from './helpers';

const run = (jd: { title: string; company: string; text: string }) => analyzeJob(jd, DEFAULT_PROFILE);

describe('Java backend JD (LinkedIn style)', () => {
  const r = run(JAVA_BACKEND);

  it('detects the required Java stack', () => {
    expect(keys(r, 'required')).toEqual(
      expect.arrayContaining([
        'java', 'spring-boot', 'rest-api', 'microservices', 'spring-cloud', 'kafka', 'junit', 'mockito',
        'docker', 'kubernetes', 'core-java', 'multithreading', 'collections', 'hibernate', 'jpa',
        'spring-data-jpa', 'design-patterns', 'solid', 'cicd', 'jenkins', 'system-design', 'unit-testing',
      ]),
    );
  });

  it('does not invent Spring (framework) from "Spring Boot"/"Spring Data JPA", nor JavaScript', () => {
    expect(req(r, 'javascript')).toBeUndefined();
    expect(req(r, 'spring')).toBeUndefined();
  });

  it('treats slash lists of alternatives as "any one of" groups', () => {
    expect(req(r, 'group:sql-db')).toMatchObject({ status: 'have', importance: 'required', satisfiedBy: 'PostgreSQL' });
    expect(req(r, 'group:cloud')).toMatchObject({ status: 'missing', importance: 'required' });
    expect(req(r, 'group:build-tool')?.members).toEqual(['maven', 'gradle']);
    expect(req(r, 'aws')).toBeUndefined();
  });

  it('puts "Nice to have" skills in preferred', () => {
    expect(req(r, 'redis')?.importance).toBe('preferred');
  });

  it('gives partial credit through related skills', () => {
    expect(req(r, 'spring-data-jpa')?.status).toBe('partial');
  });

  it('parses experience and finds unknown tech', () => {
    expect(r.experience.min).toBe(4);
    expect(r.experienceFit).toBeCloseTo(0.75);
    expect(r.otherTech).toEqual(expect.arrayContaining(['Apache Camel', 'Keycloak', 'Liquibase', 'Flyway']));
    expect(r.otherTech).not.toContain('PayFlow');
    expect(r.otherTech).not.toContain('Bengaluru');
  });

  it('scores in a sensible range', () => {
    expect(r.score).toBeGreaterThan(25);
    expect(r.score).toBeLessThan(75);
  });
});

describe('React frontend JD', () => {
  const r = run(REACT_FRONTEND);

  it('detects the React stack and concepts', () => {
    expect(keys(r, 'required')).toEqual(
      expect.arrayContaining([
        'react', 'typescript', 'responsive', 'accessibility', 'react-query', 'react-router', 'tailwind', 'scss',
        'jest', 'react-testing-library', 'performance', 'javascript', 'es6', 'html5', 'css3', 'rest-api', 'git',
      ]),
    );
  });

  it('builds any-one-of groups from "or" lists and phrases', () => {
    expect(req(r, 'group:state-mgmt')?.members).toEqual(expect.arrayContaining(['redux', 'zustand']));
    expect(req(r, 'group:e2e')?.members).toEqual(expect.arrayContaining(['cypress', 'playwright']));
    expect(req(r, 'group:bundler')).toBeDefined();
  });

  it('marks bonus section and "is a plus" as preferred', () => {
    expect(req(r, 'nextjs')?.importance).toBe('preferred');
    expect(req(r, 'storybook')?.importance).toBe('preferred');
    expect(req(r, 'graphql')?.importance).toBe('preferred');
    expect(req(r, 'react')?.importance).toBe('required');
  });

  it('SCSS is partial via CSS3; Next.js partial via React', () => {
    expect(req(r, 'scss')).toMatchObject({ status: 'partial', via: 'CSS3' });
    expect(req(r, 'nextjs')).toMatchObject({ status: 'partial', via: 'React' });
  });

  it('experience 2-4 years → min 2, full experience fit', () => {
    expect(r.experience).toMatchObject({ min: 2, max: 4 });
    expect(r.experienceFit).toBe(1);
  });

  it('does not detect React Native', () => {
    expect(req(r, 'react-native')).toBeUndefined();
  });
});

describe('Full stack JD', () => {
  const r = run(FULL_STACK);

  it('detects the MERN/PERN stack', () => {
    expect(keys(r, 'required')).toEqual(
      expect.arrayContaining([
        'nodejs', 'express', 'react', 'mongodb', 'postgresql', 'payments', 'auth', 'docker', 'cicd',
        'github-actions', 'websockets', 'dsa',
      ]),
    );
  });

  it('"any cloud platform (AWS, GCP or Azure)" is one group requirement', () => {
    const cloud = req(r, 'group:cloud');
    expect(cloud).toBeDefined();
    expect(cloud?.members).toEqual(expect.arrayContaining(['aws', 'gcp', 'azure']));
    expect(req(r, 'group:hosting')).toBeUndefined();
    expect(req(r, 'aws')).toBeUndefined();
  });

  it('Stripe or Razorpay → the single payments skill, which the user has', () => {
    expect(req(r, 'payments')?.status).toBe('have');
    expect(r.requirements.filter((x) => x.key === 'payments')).toHaveLength(1);
  });

  it('auth is partial via Supabase', () => {
    expect(req(r, 'auth')).toMatchObject({ status: 'partial', via: 'Supabase' });
  });

  it('Preferred section', () => {
    expect(keys(r, 'preferred')).toEqual(expect.arrayContaining(['typescript', 'nextjs', 'redis', 'caching']));
    expect(r.experience.min).toBe(3);
  });
});

describe('Naukri key-skills JD', () => {
  const r = run(NAUKRI_KEY_SKILLS);

  it('reads the Key Skills chips as required', () => {
    expect(keys(r, 'required')).toEqual(
      expect.arrayContaining([
        'java', 'spring-boot', 'microservices', 'hibernate', 'rest-api', 'sql', 'kafka', 'docker', 'kubernetes',
        'jenkins', 'aws', 'angular',
      ]),
    );
    expect(keys(r, 'preferred')).toEqual([]);
  });

  it('parses "3 to 6 yrs" and finds Keycloak', () => {
    expect(r.experience).toMatchObject({ min: 3, max: 6 });
    expect(r.otherTech).toContain('Keycloak');
    expect(r.otherTech).not.toContain('MCA');
  });

  it('lists missing required skills in the learn list first', () => {
    const first = r.learn[0];
    expect(first.importance).toBe('required');
    expect(first.status).toBe('missing');
  });
});

describe('Unusual wording JD', () => {
  const r = run(UNUSUAL_WORDING);

  it('maps phrases to skills', () => {
    expect(keys(r, 'required')).toEqual(
      expect.arrayContaining([
        'go', 'postgresql', 'python', 'cicd', 'terraform', 'auth', 'payments', 'event-driven', 'git', 'unit-testing',
        'system-design', 'group:mq',
      ]),
    );
  });

  it('"It\'d be lovely if…" sentence is preferred', () => {
    expect(req(r, 'kubernetes')?.importance).toBe('preferred');
    expect(req(r, 'react')?.importance).toBe('preferred');
  });

  it('"5 or more years" → 5', () => {
    expect(r.experience.min).toBe(5);
    expect(r.experienceFit).toBeCloseTo(0.6);
  });
});
