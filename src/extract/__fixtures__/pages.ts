/**
 * HAND-WRITTEN page fixtures modelled on LinkedIn / Naukri job pages (not captured pages).
 * Replace or extend with trimmed real pages when markup changes.
 */

export const JD_TEXT = `We are looking for a UI Developer to build responsive web applications.
Responsibilities
- Build reusable components with React and TypeScript
- Work with REST APIs and Redux
Requirements
- 3-5 years of experience in frontend development
- Strong HTML5, CSS3 and JavaScript`;

export const JD_REST = `Nice to have
- Experience with Next.js and Jest
- Exposure to Docker and AWS`;

const leftList = `
<div class="scaffold-layout__list">
  <ul>
    <li><a href="/jobs/view/111/">Java Developer</a><a href="https://www.linkedin.com/company/acme/">Acme</a>
        <button>Show more</button></li>
    <li><a href="/jobs/view/222/">Data Engineer</a><a href="https://www.linkedin.com/company/globex/">Globex</a></li>
  </ul>
</div>`;

/** /jobs/search/?currentJobId=… with the job open in the right-hand panel (current class names). */
export const LINKEDIN_SEARCH_PANEL = `
<div class="jobs-search__job-details--wrapper">
${leftList}
<div class="jobs-search__job-details--container">
  <div class="job-details-jobs-unified-top-card__container--two-pane">
    <div class="job-details-jobs-unified-top-card__company-name">
      <a href="https://www.linkedin.com/company/larsen-&-toubro/life">Larsen &amp; Toubro</a>
    </div>
    <div class="t-24 job-details-jobs-unified-top-card__job-title">
      <h1 class="t-24 t-bold inline"><a href="/jobs/view/4012345678/">UI Developer</a></h1>
    </div>
  </div>
  <article class="jobs-description__container">
    <div class="jobs-description__content jobs-description-content">
      <div class="jobs-box__html-content" id="job-details">
        <h2 class="text-heading-large">About the job</h2>
        <div class="mt4"><p>${JD_TEXT.replace(/\n/g, '<br>')}</p></div>
      </div>
    </div>
  </article>
</div>
</div>`;

/**
 * The failure from the bug report: none of the known class names exist (LinkedIn's newer
 * hashed classes), no <h1> — only the tab title and an "About the job" heading.
 */
export const LINKEDIN_UNKNOWN_CLASSES = `
<div class="a1b2c3">
${leftList}
<div class="d4e5f6">
  <div class="x9y8"><a href="https://www.linkedin.com/company/larsen-&-toubro/">Larsen &amp; Toubro</a></div>
  <div class="p7q6"><span>UI Developer</span></div>
  <div class="m3n2">
    <div><h2>About the job</h2></div>
    <div><span>${JD_TEXT.replace(/\n/g, '<br>')}</span></div>
  </div>
  <div><h2>About the company</h2><p>Larsen &amp; Toubro is an Indian multinational.</p></div>
</div>
</div>`;

/** /jobs/view/ page whose description is truncated until "See more" is clicked. */
export const LINKEDIN_VIEW_TRUNCATED = `
<div class="job-view-layout jobs-details">
  <div class="job-details-jobs-unified-top-card__job-title"><h1>Senior UI Developer | LinkedIn</h1></div>
  <div class="job-details-jobs-unified-top-card__company-name"><a href="/company/tcs/">Tata Consultancy Services</a></div>
  <article class="jobs-description__container">
    <div class="jobs-description__content">
      <div id="job-details"><h2>About the job</h2><span id="jd-body">${JD_TEXT.replace(/\n/g, '<br>')}</span></div>
    </div>
    <footer><button class="jobs-description__footer-button" aria-label="Click to see more description">See more</button></footer>
  </article>
</div>`;

/** Naukri job page (styles_* hashed suffixes as on naukri.com). */
export const NAUKRI_PAGE = `
<section class="styles_job-header-container___0wLZ">
  <div class="styles_jd-header__abc">
    <h1 class="styles_jd-header-title__rZwM1" title="Java Developer">Java Developer</h1>
    <div class="styles_jd-header-comp-name__MvqAI"><a title="Infosys Careers" href="/infosys-jobs-careers-1234">Infosys</a><a class="styles_amb-rating__4UyFL">3.6</a><span>2345 Reviews</span></div>
  </div>
  <div class="styles_jhc__exp-salary-container__NXsVd">
    <div class="styles_jhc__exp__k_giM"><i class="ni-icon-bag"></i><span>0 - 3 years</span></div>
    <div class="styles_jhc__salary__jdfEC"><i class="ni-icon-salary"></i><span>Not Disclosed</span></div>
  </div>
  <div class="styles_jhc__loc___Du2H"><i class="ni-icon-location"></i><span><a>Bengaluru</a></span></div>
</section>
<section class="styles_job-desc-container__txpYf">
  <div class="styles_JDC__dang-inner-html__h0K4t">We need a Java developer with Spring Boot and PostgreSQL. Build microservices and REST APIs for our banking platform.</div>
  <div class="styles_key-skill__GIPn_"><div class="styles_heading__veHpg">Key skills</div>
    <a><span>Kafka</span></a><a><span>Docker</span></a><a><span>Spring Boot</span></a>
  </div>
</section>`;

// ── Job Safety Check fixtures ──────────────────────────────────────────────────

/** Left-hand list with its own "ago" text, which must NOT be read as this job's age. */
const leftListWithAges = `
<div class="scaffold-layout__list">
  <ul>
    <li><a href="/jobs/view/111/">Java Developer</a><span>1 day ago</span><span>5 applicants</span></li>
  </ul>
</div>`;

/** Search page, job open in the right panel, marked "Reposted 2 months ago · Over 100 applicants". */
export const LINKEDIN_REPOSTED_OLD = `
<div class="jobs-search__job-details--wrapper">
${leftListWithAges}
<div class="jobs-search__job-details--container">
  <div class="job-details-jobs-unified-top-card__container--two-pane">
    <div class="job-details-jobs-unified-top-card__company-name"><a href="/company/acme/">Acme Software</a></div>
    <div class="t-24 job-details-jobs-unified-top-card__job-title"><h1>Backend Engineer</h1></div>
    <div class="job-details-jobs-unified-top-card__tertiary-description-container">
      <span>Pune, Maharashtra · Reposted 2 months ago · Over 100 applicants</span>
    </div>
  </div>
  <article class="jobs-description__container">
    <div class="jobs-box__html-content" id="job-details">
      <h2>About the job</h2><p>${JD_TEXT.replace(/\n/g, '<br>')}</p>
    </div>
  </article>
</div>
</div>`;

/** /jobs/view/ page that is closed: "No longer accepting applications". */
export const LINKEDIN_EXPIRED = `
<div class="job-view-layout jobs-details">
  <div class="job-details-jobs-unified-top-card__job-title"><h1>Frontend Developer</h1></div>
  <div class="job-details-jobs-unified-top-card__company-name"><a href="/company/initech/">Initech</a></div>
  <div class="job-details-jobs-unified-top-card__primary-description-container">
    <span>Bengaluru, Karnataka · 3 weeks ago · 150 applicants</span>
  </div>
  <div class="jobs-details-top-card__apply-error">
    <span class="artdeco-inline-feedback__message">No longer accepting applications</span>
  </div>
  <article class="jobs-description__container">
    <div id="job-details"><h2>About the job</h2><span>${JD_TEXT.replace(/\n/g, '<br>')}</span></div>
  </article>
</div>`;
