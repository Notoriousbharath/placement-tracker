// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { SELECTORS } from '../config/selectors';
import { analyzeJob } from '../engine';
import { DEFAULT_PROFILE } from '../storage/defaults';
import { extractJob } from './extractJob';

function page(url: string, html: string) {
  (window as unknown as { happyDOM: { setURL(u: string): void } }).happyDOM.setURL(url);
  document.body.innerHTML = html;
}

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  document.head.innerHTML = '';
});

const LONG_JD = 'We need a Java developer with Spring Boot and PostgreSQL. '.repeat(5);

describe('extractJob', () => {
  it('reads LinkedIn job pages', () => {
    page(
      'https://www.linkedin.com/jobs/view/3912345678/',
      `<div class="job-details-jobs-unified-top-card__job-title"><h1>Java Developer</h1></div>
       <div class="job-details-jobs-unified-top-card__company-name"><a>Acme Corp</a></div>
       <div id="job-details"><p>${LONG_JD}</p></div>`,
    );
    const r = extractJob(SELECTORS);
    expect(r).toMatchObject({ site: 'linkedin', title: 'Java Developer', company: 'Acme Corp', usedSelection: false });
    expect(r.description).toContain('Spring Boot');
  });

  it('falls back to older LinkedIn selectors', () => {
    page(
      'https://in.linkedin.com/jobs/view/java-dev-3912345678',
      `<h1 class="top-card-layout__title">Backend Engineer</h1>
       <a class="topcard__org-name-link">Globex</a>
       <div class="show-more-less-html__markup">${LONG_JD}</div>`,
    );
    expect(extractJob(SELECTORS)).toMatchObject({ title: 'Backend Engineer', company: 'Globex' });
  });

  it('reads Naukri pages and appends the Key Skills chips', () => {
    page(
      'https://www.naukri.com/job-listings-java-developer-123',
      `<h1 class="styles_jd-header-title__rZwM1">Java Developer</h1>
       <div class="styles_jd-header-comp-name__MvqAI"><a>Infosys</a><span>3.6 Reviews</span></div>
       <section class="styles_job-desc-container__txpYf"><div class="styles_JDC__dang-inner-html__h0K4t">${LONG_JD}</div></section>
       <div class="styles_key-skill__GIPn_"><div>Key skills</div><a><span>Kafka</span></a><a><span>Docker</span></a></div>`,
    );
    const r = extractJob(SELECTORS);
    expect(r).toMatchObject({ site: 'naukri', title: 'Java Developer', company: 'Infosys' });
    expect(r.description).toMatch(/Key Skills\nKafka, Docker$/);
    const a = analyzeJob({ text: r.description, title: r.title }, DEFAULT_PROFILE);
    expect(a.requirements.map((x) => x.key)).toEqual(expect.arrayContaining(['kafka', 'docker', 'spring-boot']));
  });

  it('uses selected text (> 150 chars) on any site', () => {
    page('https://careers.example.com/jobs/1', `<h1>Platform Engineer</h1><p id="jd">${LONG_JD}</p><p>Footer</p>`);
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('jd')!);
    window.getSelection()!.addRange(range);
    const r = extractJob(SELECTORS);
    expect(r.usedSelection).toBe(true);
    expect(r.description).toBe(LONG_JD.trim());
    expect(r.title).toBe('Platform Engineer');
  });

  it('reads schema.org JobPosting JSON-LD on generic sites', () => {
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
    const r = extractJob(SELECTORS);
    expect(r.company).toBe('Initech');
    expect(r.description).toContain('- React and TypeScript');
  });

  it('returns an empty description when nothing is found', () => {
    page('https://news.example.com/', '<h1>Headline</h1><p>Short text.</p>');
    expect(extractJob(SELECTORS).description.length).toBeLessThan(SELECTORS.minDescriptionLength);
  });
});
