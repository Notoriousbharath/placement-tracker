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
}

export interface SelectorConfig {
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
}

export const SELECTORS: SelectorConfig = {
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
      '[class*="jobsearch-JobComponent-description"]',
      '[itemprop="description"]',
      '[class*="description" i]',
      'article',
      'main',
    ],
    descriptionHeadings: ['Job description', 'About the job', 'About the role', 'Job details'],
  },
  minSelectionLength: 150,
  minDescriptionLength: 120,
  retryMs: 3000,
  retryIntervalMs: 250,
  seeMoreText: String.raw`^(?:…|\.\.\.)?\s*(?:see|show|read|view)\s+(?:more|full\s+description)\s*$`,
};
