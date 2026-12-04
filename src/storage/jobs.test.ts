import { describe, expect, it } from 'vitest';
import { analyzeJob } from '../engine';
import { DEFAULT_PROFILE } from './defaults';
import { canonicalUrl, jobsToCsv, rescoreJobs, sourceFromUrl, upsertJob } from './jobs';

describe('canonicalUrl', () => {
  it('LinkedIn view, slug and search URLs collapse to one', () => {
    const want = 'https://www.linkedin.com/jobs/view/3912345678/';
    expect(canonicalUrl('https://www.linkedin.com/jobs/view/3912345678/?trk=abc&refId=x')).toBe(want);
    expect(canonicalUrl('https://in.linkedin.com/jobs/view/java-developer-at-acme-3912345678')).toBe(want);
    expect(canonicalUrl('https://www.linkedin.com/jobs/search/?currentJobId=3912345678&keywords=java')).toBe(want);
  });
  it('Naukri drops query strings', () => {
    expect(canonicalUrl('https://www.naukri.com/job-listings-java-developer-acme-3-to-6-years-123?src=jobsearch')).toBe(
      'https://www.naukri.com/job-listings-java-developer-acme-3-to-6-years-123',
    );
  });
  it('other sites drop tracking params and hash only', () => {
    expect(canonicalUrl('https://www.example.com/jobs/42?utm_source=x&id=7#apply')).toBe('https://example.com/jobs/42?id=7');
  });
  it('detects the source', () => {
    expect(sourceFromUrl('https://www.linkedin.com/jobs/view/1/')).toBe('LinkedIn');
    expect(sourceFromUrl('https://www.naukri.com/x')).toBe('Naukri');
    expect(sourceFromUrl('https://jobs.lever.co/x')).toBe('Other');
    expect(sourceFromUrl('pasted:abc')).toBe('Pasted');
  });
});

describe('upsertJob', () => {
  const a = analyzeJob({ text: 'Java, Docker' }, DEFAULT_PROFILE);
  const draft = { url: 'https://www.linkedin.com/jobs/view/1234567/?trk=1', title: 'Dev', company: 'Acme', description: 'Java, Docker', status: 'Saved' as const };

  it('inserts, then updates the same URL instead of duplicating', () => {
    const first = upsertJob([], draft, a, 1000);
    expect(first.updated).toBe(false);
    const second = upsertJob(first.jobs, { ...draft, url: 'https://www.linkedin.com/jobs/view/1234567/', status: 'Applied' }, a, 2000);
    expect(second.updated).toBe(true);
    expect(second.jobs).toHaveLength(1);
    expect(second.job).toMatchObject({ status: 'Applied', savedAt: 1000, updatedAt: 2000, id: first.job.id });
  });

  it('re-scoring uses the stored description', () => {
    const { jobs } = upsertJob([], draft, a);
    const rescored = rescoreJobs(jobs, { years: 3, skills: ['java', 'docker'] }, []);
    expect(rescored[0].score).toBe(100);
    expect(rescored[0].missing).toEqual([]);
  });
});

describe('jobsToCsv', () => {
  it('escapes quotes/commas and neutralises formulas', () => {
    const a = analyzeJob({ text: 'Java, Docker' }, DEFAULT_PROFILE);
    const { jobs } = upsertJob([], { url: 'pasted:1', title: '=HYPERLINK("x")', company: 'A, B', description: 'Java, Docker', status: 'Saved' }, a);
    const csv = jobsToCsv(jobs);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"A, B"');
    expect(csv).toContain('Docker');
  });
});
