/**
 * DOM selectors used to read job posts. Job sites change their markup often — update the
 * lists here (first match wins, so put the most specific selector first).
 */
export interface SiteSelectors {
  title: string[];
  company: string[];
  description: string[];
  /** Skill "chips" (Naukri's Key Skills). Their text is appended under a "Key Skills" heading. */
  keySkills?: string[];
}

export interface SelectorConfig {
  linkedin: SiteSelectors;
  naukri: SiteSelectors;
  generic: SiteSelectors;
  /** If the user has selected more text than this on the page, use the selection instead. */
  minSelectionLength: number;
  /** Description shorter than this is treated as "not found" (popup shows Paste JD). */
  minDescriptionLength: number;
}

export const SELECTORS: SelectorConfig = {
  linkedin: {
    title: [
      '.job-details-jobs-unified-top-card__job-title h1',
      '.job-details-jobs-unified-top-card__job-title',
      '.jobs-unified-top-card__job-title',
      '.top-card-layout__title',
      'h1.t-24',
      'h1',
    ],
    company: [
      '.job-details-jobs-unified-top-card__company-name a',
      '.job-details-jobs-unified-top-card__company-name',
      '.jobs-unified-top-card__company-name',
      '.topcard__org-name-link',
      '.top-card-layout__card .topcard__flavor a',
    ],
    description: [
      '#job-details',
      '.jobs-description__content',
      '.jobs-description-content__text',
      '.show-more-less-html__markup',
      '.description__text',
      '.jobs-box__html-content',
    ],
  },
  naukri: {
    title: ['[class*="jd-header-title"]', 'h1'],
    company: ['[class*="jd-header-comp-name"] > a', '[class*="jd-header-comp-name"]'],
    description: [
      '[class*="job-desc"]',
      '[class*="JDC__dang-inner-html"]',
      '[class*="dang-inner-html"]',
    ],
    keySkills: [
      '[class*="key-skill"] a',
      '[class*="key-skill"] span[class*="chip"]',
      '[class*="keySkill"] a',
      '[class*="key-skill"] span',
    ],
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
  },
  minSelectionLength: 150,
  minDescriptionLength: 120,
};
