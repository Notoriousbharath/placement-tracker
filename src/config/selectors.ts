/**
 * DOM selectors used to read job posts. Job sites change their markup often — update the
 * lists here (first match wins, so put the most specific selector first).
 *
 * Besides these selectors, the extractor has class-name-independent fallbacks:
 *  - the section under a heading listed in `descriptionHeadings` ("About the job"),
 *  - "Title | Company | LinkedIn" parsed from the tab title,
 *  - a company link (`companyLinks`) near the job title.
 */
export interface SiteSelectors {
  title: string[];
  company: string[];
  description: string[];
  /** Skill "chips" (Naukri's Key Skills). Their text is appended under a "Key Skills" heading. */
  keySkills?: string[];
  /** Buttons that expand a truncated description ("See more"). Clicked before reading. */
  seeMore?: string[];
  /** Headings whose section is the job description, matched case-insensitively on the whole text. */
  descriptionHeadings?: string[];
  /** Links that point to a company page (used to find the company near the title). */
  companyLinks?: string[];
  /** Suffixes removed from titles, e.g. " | LinkedIn". Regex sources, case-insensitive. */
  titleSuffixes?: string[];
  /**
   * Experience shown outside the JD (Naukri's header: briefcase icon + "0 - 3 years").
   * Appended to the text as "Experience: …" so the engine can read it.
   */
  experience?: string[];
  /**
   * Job Safety Check: the area around the job header (first match wins). Short lines in it
   * that match `pageInfoText` (posted age, applicants, "Reposted", expiry banners) are passed
   * to the safety check. If none matches, a few levels above the description are used.
   */
  metaScope?: string[];
  /** Elements (inside metaScope) whose text is page info, e.g. "Over 100 applicants". */
  pageInfo?: string[];
}

/**
 * A job site: pages on `host` (or any subdomain) whose path matches `path` (regex source,
 * case-insensitive; omitted = every page) are auto-scored.
 */
export interface JobSiteRule {
  host: string;
  path?: string;
}

/**
 * Sites whose pages are auto-scored when nothing is selected. Any other page is only
 * auto-scored if it contains schema.org JobPosting data (most company career pages do).
 * A text selection (> minSelectionLength) is analysed on every site regardless.
 */
export const JOB_SITES: JobSiteRule[] = [
  { host: 'linkedin.com', path: String.raw`^/jobs(?:/|$)` }, // not the feed or profiles
  { host: 'naukri.com', path: String.raw`/job-listings-` },
  { host: 'indeed.com' },
  { host: 'glassdoor.com' },
  { host: 'glassdoor.co.in' },
  { host: 'foundit.in' },
  { host: 'instahyre.com' },
  { host: 'wellfound.com' },
  { host: 'cutshort.io' },
  { host: 'hirist.tech' },
  { host: 'iimjobs.com' },
  { host: 'shine.com' },
  { host: 'monster.com' },
  { host: 'internshala.com' },
  { host: 'lever.co' }, // jobs.lever.co
  { host: 'greenhouse.io' }, // boards.greenhouse.io, job-boards.greenhouse.io
  { host: 'myworkdayjobs.com' },
  { host: 'smartrecruiters.com' },
  { host: 'ashbyhq.com' },
];

export interface SelectorConfig {
  /** See JOB_SITES. Passed into the injected script, so it must stay plain JSON. */
  jobSites: JobSiteRule[];
  linkedin: SiteSelectors;
  naukri: SiteSelectors;
  generic: SiteSelectors;
  /** If the user has selected more text than this on the page, use the selection instead. */
  minSelectionLength: number;
  /** Description shorter than this is treated as "not found" (popup shows Paste JD). */
  minDescriptionLength: number;
  /** How long to keep retrying (clicking "See more", waiting for the panel to render). */
  retryMs: number;
  /** Delay between retries. */
  retryIntervalMs: number;
  /** Text (regex source) of buttons near the description that expand it, e.g. "…see more". */
  seeMoreText: string;
  /** Lines (regex source) kept as page info for the Job Safety Check. */
  pageInfoText: string;
  pageInfoMaxLines: number;
}

export const SELECTORS: SelectorConfig = {
  jobSites: JOB_SITES,
  linkedin: {
    title: [
      // Job opened in the right panel of /jobs/search or /jobs/collections (URL has currentJobId)
      '.jobs-search__job-details--container .job-details-jobs-unified-top-card__job-title',
      '.jobs-search__job-details--wrapper h1',
      // /jobs/view/ page and current unified top card
      '.job-details-jobs-unified-top-card__job-title h1',
      '.job-details-jobs-unified-top-card__job-title a',
      '.job-details-jobs-unified-top-card__job-title',
      '.jobs-unified-top-card__job-title',
      '.jobs-details-top-card__job-title',
      '[data-test-job-title]',
      // Logged-out public job page
      '.top-card-layout__title',
      '.topcard__title',
      'h1.t-24',
    ],
    company: [
      '.jobs-search__job-details--container .job-details-jobs-unified-top-card__company-name a',
      '.job-details-jobs-unified-top-card__company-name a',
      '.job-details-jobs-unified-top-card__company-name',
      '.job-details-jobs-unified-top-card__primary-description-container a[href*="/company/"]',
      '.jobs-unified-top-card__company-name a',
      '.jobs-unified-top-card__company-name',
      '.jobs-details-top-card__company-url',
      '[data-test-employer-name]',
      '.topcard__org-name-link',
      '.top-card-layout__card .topcard__flavor a',
    ],
    description: [
      '.jobs-search__job-details--container #job-details',
      '#job-details',
      '.jobs-description__content .jobs-box__html-content',
      '.jobs-description__content',
      '.jobs-description-content__text',
      '.jobs-description__container',
      '[data-test-job-description]',
      '.show-more-less-html__markup',
      '.description__text',
      '.jobs-box__html-content',
    ],
    seeMore: [
      'button.jobs-description__footer-button',
      '.jobs-description__footer-button',
      'button[aria-label*="see more" i]',
      'button[aria-label*="more description" i]',
      'button.show-more-less-html__button--more',
      'button[data-tracking-control-name*="show-more" i]',
    ],
    descriptionHeadings: ['About the job', 'Job description', 'About this job'],
    companyLinks: ['a[href*="linkedin.com/company/"]', 'a[href^="/company/"]'],
    titleSuffixes: [String.raw`\s*[|·–-]\s*LinkedIn\s*$`],
    metaScope: [
      '.jobs-search__job-details--container',
      '.job-view-layout',
      '.jobs-details',
      '.job-details-jobs-unified-top-card__container--two-pane',
      '.top-card-layout',
    ],
    pageInfo: [
      '.job-details-jobs-unified-top-card__primary-description-container',
      '.job-details-jobs-unified-top-card__tertiary-description-container',
      '.jobs-unified-top-card__subtitle-primary-grouping',
      '.jobs-unified-top-card__posted-date',
      '.jobs-unified-top-card__applicant-count',
      '.posted-time-ago__text',
      '.num-applicants__caption',
      '.jobs-details-top-card__apply-error',
      '.artdeco-inline-feedback__message',
      '.closed-job',
    ],
  },
  naukri: {
    title: ['h1[class*="jd-header-title"]', '[class*="jd-header-title"]', '[class*="jd-header"] h1', 'h1'],
    company: [
      '[class*="jd-header-comp-name"] > a',
      '[class*="jd-header-comp-name"] a[title]',
      '[class*="jd-header-comp-name"]',
      '[class*="jd-header"] a[href*="-jobs-careers-"]',
    ],
    description: [
      '[class*="JDC__dang-inner-html"]',
      '[class*="dang-inner-html"]',
      'section[class*="job-desc"]',
      '[class*="job-desc"]',
    ],
    keySkills: [
      '[class*="key-skill"] a',
      '[class*="key-skill"] span[class*="chip"]',
      '[class*="keySkill"] a',
      '[class*="key-skill"] span',
    ],
    experience: [
      '[class*="jhc__exp"] span',
      '[class*="jhc__exp"]',
      '[class*="jd-header"] [class*="exp-wrap"]',
      '[class*="jd-header"] [class*="__exp"]',
      '[class*="job-header"] [class*="exp"]',
    ],
    seeMore: ['[class*="job-desc"] [class*="read-more" i]', '[class*="job-desc"] [class*="readMore"]'],
    descriptionHeadings: ['Job description', 'Job Description'],
    companyLinks: ['a[href*="-jobs-careers-"]'],
    titleSuffixes: [String.raw`\s*[|–-]\s*Naukri(?:\.com)?\s*$`],
    metaScope: ['[class*="jd-header"]', '[class*="job-header"]', '#job_header'],
    pageInfo: ['[class*="jhc__stat"]', '[class*="jd-stats"]', '[class*="expired" i]'],
  },
  generic: {
    title: ['[class*="job-title" i]', '[class*="jobTitle"]', '[data-testid*="job-title" i]', '#jobTitle', 'h1'],
    company: [
      '[class*="company-name" i]',
      '[class*="companyName"]',
      '[data-testid*="company" i]',
      '[itemprop="hiringOrganization"]',
    ],
    description: [
      '#jobDescriptionText', // Indeed
      '[class*="jobDescription"]',
      '[class*="job-description" i]',
      '[id*="job-description" i]',
      '[data-qa*="job-description" i]', // Lever
      '[class*="jobsearch-JobComponent-description"]',
      '[itemprop="description"]',
      '[class*="description" i]',
      'article',
      'main',
    ],
    descriptionHeadings: ['Job description', 'About the job', 'About the role', 'Job details'],
    metaScope: ['[class*="jobsearch-ViewJobLayout"]', '[class*="JobDetails_jobDetailsContainer"]', '[class*="job-header" i]'],
    pageInfo: ['[class*="posted" i]', '[data-testid*="posted" i]', '[class*="applicant" i]', '[class*="expired" i]'],
  },
  minSelectionLength: 150,
  minDescriptionLength: 120,
  retryMs: 3000,
  retryIntervalMs: 250,
  pageInfoText: String.raw`\b(?:ago|applicants?|applications|clicked\s+apply|reposted|posted|expired|no\s+longer|accepting|closed|openings?|just\s+now)\b`,
  pageInfoMaxLines: 12,
  seeMoreText: String.raw`^(?:…|\.\.\.)?\s*(?:see|show|read|view)\s+(?:more|full\s+description)\s*$`,
};
