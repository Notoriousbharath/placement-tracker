// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { SELECTORS, type SelectorConfig } from '../config/selectors';
import { analyzeJob } from '../engine';
import { DEFAULT_PROFILE } from '../storage/defaults';
import {
  JD_REST,
  JD_TEXT,
  LINKEDIN_SEARCH_PANEL,
  LINKEDIN_UNKNOWN_CLASSES,
  LINKEDIN_VIEW_TRUNCATED,
  LINKEDIN_EXPIRED,
  LINKEDIN_REPOSTED_OLD,
  NAUKRI_PAGE,
} from './__fixtures__/pages';
import { extractJob, type ExtractedJob } from './extractJob';
import { pickBest } from './pickBest';
import { decide } from './decide';
import { checkSafety, freshnessLine } from '../engine/safety';

// Same config as production, with a short retry window so tests stay fast.
const CFG: SelectorConfig = { ...SELECTORS, retryMs: 600, retryIntervalMs: 20 };

function page(url: string, html: string, title = '') {
  (window as unknown as { happyDOM: { setURL(u: string): void } }).happyDOM.setURL(url);
  document.title = title;
  document.body.innerHTML = html;
}

function select(el: Element) {
  const range = document.createRange();
  range.selectNodeContents(el);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
}

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

const LONG_JD = 'We need a Java developer with Spring Boot and PostgreSQL. '.repeat(5);

describe('LinkedIn — automatic reading', () => {
  it('search page with the job open in the right panel (currentJobId)', async () => {
    page(
      'https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=ui%20developer',
      LINKEDIN_SEARCH_PANEL,
      '(3) UI Developer | Larsen & Toubro | LinkedIn',
    );
    const r = await extractJob(CFG);
    expect(r).toMatchObject({ site: 'linkedin', title: 'UI Developer', company: 'Larsen & Toubro', usedSelection: false });
    expect(r.description).toContain('Build reusable components with React');
    expect(r.description).not.toContain('Data Engineer'); // left-hand list ignored
  });

  it('unknown class names (the reported bug): title/company from the tab title, JD from "About the job"', async () => {
    page(
      'https://www.linkedin.com/jobs/search/?currentJobId=4012345678',
      LINKEDIN_UNKNOWN_CLASSES,
      'UI Developer | Larsen & Toubro | LinkedIn',
    );
    const r = await extractJob(CFG);
    expect(r.title).toBe('UI Developer');
    expect(r.company).toBe('Larsen & Toubro');
    expect(r.description).toContain('3-5 years of experience');
    expect(r.description).not.toContain('Indian multinational'); // "About the company" not included
    expect(r.description.length).toBeGreaterThanOrEqual(CFG.minDescriptionLength);

    const a = analyzeJob({ text: r.description, title: r.title, company: r.company }, DEFAULT_PROFILE);
    expect(a.requirements.map((x) => x.key)).toEqual(expect.arrayContaining(['react', 'typescript', 'redux']));
    expect(a.experience.min).toBe(3);
  });

  it('company from a /company/ link near the JD when the tab title has none', async () => {
    page('https://www.linkedin.com/jobs/view/4012345678/', LINKEDIN_UNKNOWN_CLASSES, 'LinkedIn');
    const r = await extractJob(CFG);
    expect(r.company).toBe('Larsen & Toubro');
    expect(r.description).toContain('React');
  });

  it('/jobs/view/ page: clicks "See more", cleans " | LinkedIn" from the title', async () => {
    page('https://www.linkedin.com/jobs/view/4012345678/', LINKEDIN_VIEW_TRUNCATED, 'Senior UI Developer | TCS | LinkedIn');
    let clicks = 0;
    document.querySelector('.jobs-description__footer-button')!.addEventListener('click', () => {
      clicks++;
      document.getElementById('jd-body')!.innerHTML += '<br>' + JD_REST.replace(/\n/g, '<br>');
    });
    const r = await extractJob(CFG);
    expect(clicks).toBe(1);
    expect(r.title).toBe('Senior UI Developer');
    expect(r.company).toBe('Tata Consultancy Services');
    expect(r.description).toContain('Next.js and Jest'); // text revealed by "See more"
  });

  it('does not click unrelated "Show more" buttons outside the description', async () => {
    page('https://www.linkedin.com/jobs/search/?currentJobId=1', LINKEDIN_SEARCH_PANEL, 'UI Developer | L&T | LinkedIn');
    let clicked = false;
    document.querySelector('.scaffold-layout__list button')!.addEventListener('click', () => (clicked = true));
    await extractJob(CFG);
    expect(clicked).toBe(false);
  });

  it('retries while the right panel is still rendering', async () => {
    page('https://www.linkedin.com/jobs/search/?currentJobId=4012345678', '<div id="root"></div>', 'UI Developer | Larsen & Toubro | LinkedIn');
    setTimeout(() => (document.getElementById('root')!.innerHTML = LINKEDIN_SEARCH_PANEL), 150);
    const r = await extractJob(CFG);
    expect(r.description).toContain('Build reusable components');
  });

  it('gives up after retryMs when there is no job on the page', async () => {
    page('https://www.linkedin.com/jobs/search/?currentJobId=1', '<main><p>Loading…</p></main>', 'Jobs | LinkedIn');
    const t0 = Date.now();
    const r = await extractJob(CFG);
    expect(Date.now() - t0).toBeLessThan(CFG.retryMs + 400);
    expect(r.description.length).toBeLessThan(CFG.minDescriptionLength);
  });
});

describe('Text selection (unchanged behaviour)', () => {
  it('selection (> 150 chars) wins over automatic reading and nothing is clicked', async () => {
    page('https://www.linkedin.com/jobs/view/4012345678/', LINKEDIN_VIEW_TRUNCATED, 'Senior UI Developer | TCS | LinkedIn');
    let clicks = 0;
    document.querySelector('.jobs-description__footer-button')!.addEventListener('click', () => clicks++);
    const p = document.createElement('p');
    p.textContent = LONG_JD;
    document.body.appendChild(p);
    select(p);

    const r = await extractJob(CFG);
    expect(r.usedSelection).toBe(true);
    expect(r.description).toBe(LONG_JD.trim());
    expect(r.description).not.toContain('UI Developer to build');
    expect(r.title).toBe('Senior UI Developer'); // title/company still read from the page
    expect(r.company).toBe('Tata Consultancy Services');
    expect(clicks).toBe(0);
    expect(window.getSelection()!.toString().trim()).toBe(LONG_JD.trim()); // selection left intact
  });

  it('selection works on any site', async () => {
    page('https://careers.example.com/jobs/1', `<h1>Platform Engineer</h1><p id="jd">${LONG_JD}</p><p>Footer</p>`);
    select(document.getElementById('jd')!);
    const r = await extractJob(CFG);
    expect(r).toMatchObject({ usedSelection: true, description: LONG_JD.trim(), title: 'Platform Engineer' });
  });

  it('a short selection (≤ 150 chars) is ignored and the page is auto-read', async () => {
    page('https://www.linkedin.com/jobs/search/?currentJobId=1', LINKEDIN_SEARCH_PANEL, 'UI Developer | Larsen & Toubro | LinkedIn');
    select(document.querySelector('h2')!);
    const r = await extractJob(CFG);
    expect(r.usedSelection).toBe(false);
    expect(r.description).toContain('Build reusable components');
  });
});

describe('Naukri', () => {
  it('reads title, company (without rating) and JD, and appends Key Skills', async () => {
    page('https://www.naukri.com/job-listings-java-developer-infosys-123', NAUKRI_PAGE, 'Java Developer - Infosys - 3 to 6 years - Naukri.com');
    const r = await extractJob(CFG);
    expect(r).toMatchObject({ site: 'naukri', title: 'Java Developer', company: 'Infosys' });
    expect(r.description).toMatch(/Key Skills\nKafka, Docker, Spring Boot$/);
    const a = analyzeJob({ text: r.description, title: r.title }, DEFAULT_PROFILE);
    expect(a.requirements.map((x) => x.key)).toEqual(expect.arrayContaining(['kafka', 'docker', 'spring-boot', 'microservices']));
  });

  it('reads the experience range from the job header (not in the JD) and the engine uses it', async () => {
    page('https://www.naukri.com/job-listings-java-developer-infosys-123', NAUKRI_PAGE, 'Java Developer - Naukri.com');
    const r = await extractJob(CFG);
    expect(r.description).toContain('Experience: 0 - 3 years');
    expect(r.description).not.toContain('Not Disclosed');
    const a = analyzeJob({ text: r.description, title: r.title }, DEFAULT_PROFILE);
    expect(a.experience).toMatchObject({ min: 0, max: 3 });
    expect(a.experienceFit).toBe(1);
  });

  it('header experience without the word "years" still parses ("2-5")', async () => {
    page('https://www.naukri.com/job-listings-x-1', NAUKRI_PAGE.replace('0 - 3 years', '2-5'), 'Java Developer - Naukri.com');
    const r = await extractJob(CFG);
    expect(r.description).toContain('Experience: 2-5 years');
    expect(analyzeJob({ text: r.description }, DEFAULT_PROFILE).experience.min).toBe(2);
  });

  it('a selection on Naukri is still used as-is (no header text appended)', async () => {
    page('https://www.naukri.com/job-listings-x-1', NAUKRI_PAGE + `<p id="sel">${LONG_JD}</p>`, 'Java Developer - Naukri.com');
    select(document.getElementById('sel')!);
    const r = await extractJob(CFG);
    expect(r).toMatchObject({ usedSelection: true, description: LONG_JD.trim(), company: 'Infosys' });
  });
});

describe('Generic sites', () => {
  it('reads schema.org JobPosting JSON-LD', async () => {
    page('https://jobs.example.org/42', '<h1>Careers</h1>');
    const s = document.createElement('script');
    s.type = 'application/ld+json';
    s.textContent = JSON.stringify({
      '@type': 'JobPosting',
      title: 'React Developer',
      hiringOrganization: { name: 'Initech' },
      description: `<p>About us</p><ul><li>React and TypeScript</li><li>Jest</li></ul><p>${LONG_JD}</p>`,
    });
    document.head.appendChild(s);
    const r = await extractJob(CFG);
    expect(r).toMatchObject({ title: 'React Developer', company: 'Initech', isJobPage: true });
    expect(r.description).toContain('- React and TypeScript');
  });
});

describe('Job-page detection (JOB_SITES allowlist + JobPosting JSON-LD)', () => {
  const SITE_JD = LONG_JD.repeat(2); // generic selectors need 300+ chars
  const CHAT_PAGE =`<main><h1>New chat</h1><div class="description">${LONG_JD}</div><button>Show more</button></main>`;
  const run = async () => {
    const job = await extractJob(CFG);
    return { job, d: decide(job, { minDescriptionLength: CFG.minDescriptionLength }) };
  };

  it('claude.ai is not analyzed: page not read, nothing clicked, no retry, popup offers Paste JD', async () => {
    page('https://claude.ai/chat/123', CHAT_PAGE, 'Claude');
    let clicks = 0;
    document.querySelector('button')!.addEventListener('click', () => clicks++);
    const t0 = Date.now();
    const { job, d } = await run();
    expect(Date.now() - t0).toBeLessThan(200);
    expect(job).toMatchObject({ isJobPage: false, description: '' });
    expect(clicks).toBe(0);
    expect(d).toEqual({ phase: 'notjob' });
  });

  it('claude.ai with a selection is analyzed (selection works on every site)', async () => {
    page('https://claude.ai/chat/123', CHAT_PAGE, 'Claude');
    select(document.querySelector('.description')!);
    const { job, d } = await run();
    expect(job).toMatchObject({ usedSelection: true, isJobPage: false, description: LONG_JD.trim() });
    expect(d).toEqual({ phase: 'result', text: LONG_JD.trim() });
  });

  it.each([
    'https://www.linkedin.com/feed/',
    'https://www.linkedin.com/in/someone/',
    'https://www.linkedin.com/jobsearch-tips/', // not /jobs/
    'https://www.naukri.com/',
    'https://www.naukri.com/mnjuser/homepage',
    'https://notindeed.com/viewjob', // not a subdomain of indeed.com
  ])('%s is not a job page', async (url) => {
    page(url, `<main><article>${LONG_JD}</article></main>`);
    const { job, d } = await run();
    expect(job.isJobPage).toBe(false);
    expect(d).toEqual({ phase: 'notjob' });
  });

  it.each([
    ['LinkedIn jobs search', 'https://www.linkedin.com/jobs/search/?currentJobId=4012345678', LINKEDIN_SEARCH_PANEL],
    ['LinkedIn job view', 'https://www.linkedin.com/jobs/view/4012345678/', LINKEDIN_VIEW_TRUNCATED],
    ['Naukri job listing', 'https://www.naukri.com/job-listings-java-developer-acme-bengaluru-3-to-5-years-011224000123', NAUKRI_PAGE],
    ['Indeed', 'https://in.indeed.com/viewjob?jk=abc123', `<h1>Java Developer</h1><div id="jobDescriptionText">${SITE_JD}</div>`],
    ['Glassdoor', 'https://www.glassdoor.co.in/job-listing/java-developer-acme-JV_IC123.htm', `<h1>Java Developer</h1><div class="JobDetails_jobDescription__abc">${SITE_JD}</div>`],
    ['Glassdoor .com', 'https://www.glassdoor.com/job-listing/x.htm', `<div class="jobDescriptionContent">${SITE_JD}</div>`],
    ['Greenhouse', 'https://job-boards.greenhouse.io/acme/jobs/123', `<h1>Java Developer</h1><div class="job__description">${SITE_JD}</div>`],
    ['Lever', 'https://jobs.lever.co/acme/abc-123', `<h2>Java Developer</h2><div class="section page-centered" data-qa="job-description">${SITE_JD}</div>`],
  ])('%s is analyzed', async (_name, url, html) => {
    page(url, html as string);
    const { job, d } = await run();
    expect(job.isJobPage).toBe(true);
    expect(d.phase).toBe('result');
  });

  it('a company career page with JobPosting JSON-LD is analyzed', async () => {
    page('https://careers.acme-corp.com/openings/backend-engineer', `<h1>Backend Engineer</h1><div class="job-body">${LONG_JD}</div>`);
    const s = document.createElement('script');
    s.type = 'application/ld+json';
    s.textContent = JSON.stringify([
      { '@context': 'https://schema.org', '@type': 'Organization', name: 'Acme' },
      { '@context': 'https://schema.org', '@type': ['JobPosting'], title: 'Backend Engineer', hiringOrganization: { name: 'Acme' }, description: LONG_JD },
    ]);
    document.head.appendChild(s);
    const { job, d } = await run();
    expect(job).toMatchObject({ isJobPage: true, title: 'Backend Engineer', company: 'Acme' });
    expect(d.phase).toBe('result');
  });

  it('a career page without JobPosting data is not a job page', async () => {
    page('https://careers.acme-corp.com/openings/backend-engineer', `<h1>Backend Engineer</h1><div class="job-body">${LONG_JD}</div>`);
    const s = document.createElement('script');
    s.type = 'application/ld+json';
    s.textContent = JSON.stringify({ '@type': 'Organization', name: 'Acme' });
    document.head.appendChild(s);
    expect((await run()).job.isJobPage).toBe(false);
  });
});

describe('decide (popup)', () => {
  const base: ExtractedJob = { url: 'https://x.com/', site: 'generic', title: '', company: '', description: LONG_JD, usedSelection: false, isJobPage: true, pageInfo: '' };
  const min = CFG.minDescriptionLength;

  it('job page with a description → result; with too little text → paste', () => {
    expect(decide(base, { minDescriptionLength: min }).phase).toBe('result');
    expect(decide({ ...base, description: 'short' }, { minDescriptionLength: min }).phase).toBe('paste');
  });

  it('not a job page → notjob, even if it has plenty of text', () => {
    expect(decide({ ...base, isJobPage: false }, { minDescriptionLength: min })).toEqual({ phase: 'notjob' });
    expect(decide({ ...base, isJobPage: false, description: '' }, { minDescriptionLength: min })).toEqual({ phase: 'notjob' });
  });

  it('a selection is analyzed on non-job pages', () => {
    expect(decide({ ...base, isJobPage: false, usedSelection: true }, { minDescriptionLength: min }).phase).toBe('result');
  });

  it('unreadable tab → paste with the error', () => {
    expect(decide(undefined, { minDescriptionLength: min, error: 'Nope.' })).toEqual({ phase: 'paste', notice: 'Nope.' });
  });
});

describe('pickBest (multiple frames)', () => {
  const job = (over: Partial<ExtractedJob>): ExtractedJob => ({
    url: 'https://www.linkedin.com/jobs/view/1/',
    site: 'linkedin',
    title: '',
    company: '',
    description: '',
    usedSelection: false,
    isJobPage: true,
    pageInfo: '',
    ...over,
  });

  it('the posting counts as a job page if any frame is one', () => {
    const r = pickBest([
      { main: true, job: job({ url: 'https://careers.example.com/', isJobPage: false, description: 'short' }) },
      { main: false, job: job({ url: 'https://boards.greenhouse.io/x/jobs/1', description: JD_TEXT }) },
    ]);
    expect(r?.isJobPage).toBe(true);
    expect(pickBest([{ main: true, job: job({ isJobPage: false }) }])?.isJobPage).toBe(false);
  });

  it('prefers the frame with the longest description, filling title/company from the top frame', () => {
    const r = pickBest([
      { main: true, job: job({ title: 'UI Developer', company: 'L&T', description: 'short' }) },
      { main: false, job: job({ url: 'about:blank', description: JD_TEXT }) },
    ]);
    expect(r).toMatchObject({ title: 'UI Developer', company: 'L&T', description: JD_TEXT, url: 'https://www.linkedin.com/jobs/view/1/' });
  });

  it('a selection in any frame wins', () => {
    const r = pickBest([
      { main: true, job: job({ description: JD_TEXT }) },
      { main: false, job: job({ description: 'selected text', usedSelection: true }) },
    ]);
    expect(r?.usedSelection).toBe(true);
    expect(r?.description).toBe('selected text');
  });

  it('ignores frames that returned nothing', () => {
    expect(pickBest([{ main: false, job: null }])).toBeUndefined();
  });
});

describe('Job Safety Check — page info', () => {
  const NOW = Date.parse('2026-12-05T10:00:00Z');
  const safety = (job: ExtractedJob) =>
    checkSafety({ text: job.description, title: job.title, company: job.company, pageInfo: job.pageInfo, skillsFound: 8, now: NOW });

  it('old reposted LinkedIn job: reads the right panel only (not the left list)', async () => {
    page('https://www.linkedin.com/jobs/search/?currentJobId=4012345678', LINKEDIN_REPOSTED_OLD, 'Backend Engineer | Acme Software | LinkedIn');
    const job = await extractJob(CFG);
    expect(job.pageInfo).toBe('Pune, Maharashtra · Reposted 2 months ago · Over 100 applicants');
    const r = safety(job);
    expect(freshnessLine(r.freshness)).toBe('🕒 Posted 2 months ago · Over 100 applicants · Reposted');
    expect(r.freshness.label).toBe('ghost');
    // The fixture JD is under 400 characters, so "short" is flagged too.
    expect(r.flags.map((f) => f.id)).toEqual(['short', 'old-post', 'reposted']);
    expect(r.level).toBe('high');
  });

  it('expired LinkedIn page: "No longer accepting applications"', async () => {
    page('https://www.linkedin.com/jobs/view/4012345678/', LINKEDIN_EXPIRED, 'Frontend Developer | Initech | LinkedIn');
    const job = await extractJob(CFG);
    expect(job.pageInfo).toContain('No longer accepting applications');
    expect(job.pageInfo).toContain('3 weeks ago · 150 applicants');
    const r = safety(job);
    expect(r.flags.map((f) => f.id)).toEqual(['expired', 'short']);
    expect(r.freshness).toMatchObject({ ageDays: 21, applicants: 150, label: 'ageing' });
  });

  it('a selection is still used as-is (nothing clicked); page info is read passively', async () => {
    page('https://www.linkedin.com/jobs/view/4012345678/', LINKEDIN_EXPIRED, 'Frontend Developer | Initech | LinkedIn');
    let clicks = 0;
    document.addEventListener('click', () => clicks++, true);
    const p = document.createElement('p');
    p.textContent = LONG_JD;
    document.body.appendChild(p);
    select(p);
    const job = await extractJob(CFG);
    expect(job).toMatchObject({ usedSelection: true, description: LONG_JD.trim() });
    expect(job.pageInfo).toContain('No longer accepting applications');
    expect(clicks).toBe(0);
    expect(window.getSelection()!.toString().trim()).toBe(LONG_JD.trim());
  });

  it('JSON-LD datePosted / validThrough are passed on', async () => {
    page('https://careers.acme-corp.com/openings/1', `<h1>Backend Engineer</h1>`);
    const s = document.createElement('script');
    s.type = 'application/ld+json';
    s.textContent = JSON.stringify({
      '@type': 'JobPosting', title: 'Backend Engineer', hiringOrganization: { name: 'Acme' }, description: LONG_JD,
      datePosted: '2026-11-28T09:00:00Z', validThrough: '2027-01-31',
    });
    document.head.appendChild(s);
    const job = await extractJob(CFG);
    expect(job.pageInfo).toBe('Date posted: 2026-11-28\nValid through: 2027-01-31');
    expect(safety(job).freshness).toMatchObject({ ageDays: 7, label: 'fresh' });
  });

  it('non-job pages and selections on them get no page info', async () => {
    page('https://claude.ai/chat/1', `<main><p>Reposted 2 months ago · Over 100 applicants</p><p id="t">${LONG_JD}</p></main>`);
    expect((await extractJob(CFG)).pageInfo).toBe('');
    select(document.getElementById('t')!);
    expect((await extractJob(CFG)).pageInfo).toBe('');
  });
});
