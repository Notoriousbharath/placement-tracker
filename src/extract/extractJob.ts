import type { SelectorConfig, SiteSelectors } from '../config/selectors';

export interface ExtractedJob {
  url: string;
  site: 'linkedin' | 'naukri' | 'generic';
  title: string;
  company: string;
  description: string;
  usedSelection: boolean;
  /** On a JOB_SITES page, or the page has schema.org JobPosting data. */
  isJobPage: boolean;
  /**
   * Short lines from the job header area (posted age, applicants, "Reposted", expiry
   * banners) for the Job Safety Check. Read passively — nothing is clicked. Empty on
   * non-job pages.
   */
  pageInfo: string;
}

/**
 * Injected into the active tab with chrome.scripting.executeScript({ func: extractJob, args: [SELECTORS] }).
 * Chrome awaits the returned promise.
 *
 * IMPORTANT: this function is serialised and run in the page, so it must be fully
 * self-contained — no imports, no references to outer variables.
 *
 * Order of precedence:
 *  1. A text selection longer than cfg.minSelectionLength is read FIRST and used as the
 *     description, untouched. Nothing on the page is clicked in that case (clicking would
 *     clear the selection).
 *  2. Pages that are not job pages (not in cfg.jobSites and no schema.org JobPosting) are
 *     not read: nothing clicked, no retry, empty description, isJobPage: false. The popup
 *     then offers Paste JD.
 *  3. On job pages the job is read automatically: site selectors, then class-independent
 *     fallbacks (the "About the job" section, "Title | Company | LinkedIn" from the tab
 *     title, a company link near the description). "See more" is clicked and reading is
 *     retried for up to cfg.retryMs while the page renders.
 */
export async function extractJob(cfg: SelectorConfig): Promise<ExtractedJob> {
  // ── 1. Selection (unchanged behaviour) ──────────────────────────────────────
  const selection = (window.getSelection()?.toString() ?? '').trim();
  const usedSelection = selection.length > cfg.minSelectionLength;

  const host = location.hostname;
  const site: ExtractedJob['site'] = /(^|\.)linkedin\.com$/.test(host)
    ? 'linkedin'
    : /(^|\.)naukri\.com$/.test(host)
      ? 'naukri'
      : 'generic';
  const s: SiteSelectors = cfg[site];

  // ── helpers ─────────────────────────────────────────────────────────────────
  // Text with line breaks kept (used when innerText doesn't preserve them).
  const structuredText = (el: Element): string => {
    const c = el.cloneNode(true) as Element;
    c.querySelectorAll('script, style, noscript').forEach((x) => x.remove());
    c.querySelectorAll('br').forEach((b) => b.replaceWith('\n'));
    c.querySelectorAll('li').forEach((li) => li.prepend('- '));
    c.querySelectorAll('p, div, li, ul, ol, h1, h2, h3, h4, h5, h6, section, article, tr').forEach((b) => b.append('\n'));
    return c.textContent ?? '';
  };
  const textOf = (el: Element | null): string => {
    if (!el) return '';
    let t = (el as HTMLElement).innerText ?? el.textContent ?? '';
    const newlines = t.match(/\n/g)?.length ?? 0;
    if (
      newlines < el.querySelectorAll('br').length ||
      (newlines === 0 && el.querySelector('p, li, div, h1, h2, h3, h4'))
    ) {
      t = structuredText(el);
    }
    return t.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  };
  const query = (q: string): Element[] => {
    try {
      return Array.from(document.querySelectorAll(q));
    } catch {
      return []; // invalid selector in this browser — skip
    }
  };
  const firstEl = (list: string[] = [], minLen = 1): { el: Element; text: string } | null => {
    for (const q of list) {
      for (const el of query(q)) {
        const text = textOf(el);
        if (text.length >= minLen) return { el, text };
      }
    }
    return null;
  };
  const oneLine = (t: string) => t.split('\n').map((x) => x.trim()).filter(Boolean)[0] ?? '';
  const cleanTitle = (t: string) => {
    let out = oneLine(t).replace(/^\(\d+\+?\)\s*/, ''); // "(3) " notification counter
    for (const suf of s.titleSuffixes ?? []) out = out.replace(new RegExp(suf, 'i'), '');
    return out.trim();
  };
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // "UI Developer | Larsen & Toubro | LinkedIn" → { title, company }
  const fromDocTitle = (): { title: string; company: string } => {
    const raw = document.title.replace(/^\(\d+\+?\)\s*/, '').trim();
    let stripped = raw;
    for (const suf of s.titleSuffixes ?? []) stripped = stripped.replace(new RegExp(suf, 'i'), '');
    const hadSuffix = stripped !== raw;
    const parts = stripped.split(/\s+\|\s+/).map((p) => p.trim()).filter(Boolean);
    if (site === 'linkedin') {
      if (hadSuffix && parts.length >= 2) return { title: parts[0], company: parts[1] };
      // Search-results titles ("Java Developer jobs in Bengaluru") are not a job title.
      if (parts.length === 1 && !/\bjobs?\b/i.test(parts[0])) return { title: parts[0], company: '' };
      return { title: '', company: '' };
    }
    return { title: parts[0] ?? '', company: '' };
  };

  // Section under a heading such as "About the job" — independent of class names.
  const headingSection = (): { el: Element; text: string } | null => {
    const headings = (s.descriptionHeadings ?? []).map((h) => h.toLowerCase());
    if (!headings.length || !document.body) return null;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let best: { el: Element; text: string } | null = null;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = (n.textContent ?? '').trim().replace(/:$/, '').toLowerCase();
      if (!t || t.length > 40 || !headings.includes(t)) continue;
      let el: Element | null = n.parentElement;
      for (let depth = 0; el && depth < 6; depth++, el = el.parentElement) {
        const text = textOf(el);
        if (text.length > 30000) break; // climbed to the whole page
        if (text.length - t.length >= 150) {
          if (!best || text.length > best.text.length) best = { el, text };
          break;
        }
      }
    }
    return best;
  };

  // Company link (a /company/ URL) closest above the description inside the same panel.
  const companyNear = (anchor: Element | null): string => {
    if (!anchor || !s.companyLinks?.length) return '';
    let el: Element | null = anchor.parentElement;
    for (let depth = 0; el && depth < 10; depth++, el = el.parentElement) {
      let found = '';
      for (const q of s.companyLinks) {
        for (const a of Array.from(el.querySelectorAll(q))) {
          const text = oneLine(textOf(a));
          const before = a.compareDocumentPosition(anchor) & Node.DOCUMENT_POSITION_FOLLOWING;
          if (text && text.length <= 80 && before) found = text; // keep the last one before the description
        }
      }
      if (found) return found;
    }
    return '';
  };

  // Structured data (schema.org JobPosting) — present on many career sites.
  type Ld = { found?: boolean; title?: string; company?: string; description?: string; datePosted?: string; validThrough?: string };
  const fromJsonLd = (): Ld => {
    let ld: Ld = {};
    try {
      for (const script of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
        const data = JSON.parse(script.textContent || 'null');
        const items: unknown[] = Array.isArray(data) ? data : data?.['@graph'] ?? [data];
        for (const item of items) {
          const it = item as Record<string, any>;
          const types: unknown[] = it ? [].concat(it['@type']) : [];
          if (types.includes('JobPosting')) {
            const doc = new DOMParser().parseFromString(String(it.description ?? ''), 'text/html');
            doc.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
            doc.querySelectorAll('p, li, div, h1, h2, h3, h4, ul, ol').forEach((el) => el.append('\n'));
            doc.querySelectorAll('li').forEach((li) => li.prepend('- '));
            ld = {
              found: true,
              title: it.title,
              company: typeof it.hiringOrganization === 'object' ? it.hiringOrganization?.name : it.hiringOrganization,
              description: (doc.body.textContent ?? '').replace(/\n\s*\n\s*\n+/g, '\n\n').trim(),
              datePosted: typeof it.datePosted === 'string' ? it.datePosted.slice(0, 10) : undefined,
              validThrough: typeof it.validThrough === 'string' ? it.validThrough.slice(0, 10) : undefined,
            };
          }
        }
      }
    } catch {
      /* malformed JSON-LD — ignore */
    }
    return ld;
  };

  const keySkillsText = (): string => {
    if (!s.keySkills?.length) return '';
    const chips = new Set<string>();
    for (const q of s.keySkills) {
      for (const el of query(q)) {
        const t = textOf(el).replace(/\s+/g, ' ');
        if (t && t.length <= 40 && !/key\s*skills/i.test(t)) chips.add(t);
      }
      if (chips.size) break;
    }
    return chips.size ? `\n\nKey Skills\n${[...chips].join(', ')}` : '';
  };

  // "0 - 3 years" from a header outside the JD (Naukri).
  const experienceText = (): string => {
    const raw = oneLine(firstEl(s.experience)?.text ?? '');
    if (!/\d/.test(raw) || raw.length > 40) return '';
    const withUnit = /\b(?:years?|yrs?)\b/i.test(raw) ? raw : `${raw} years`;
    return `\n\nExperience: ${withUnit}`;
  };

  const read = () => {
    const minLen = site === 'generic' ? 300 : 50;
    const bySelector = firstEl(s.description, minLen);
    const byHeading = headingSection();
    let descEl: Element | null = bySelector?.el ?? byHeading?.el ?? null;
    let description = bySelector?.text ?? '';
    if (byHeading && byHeading.text.length > description.length && description.length < cfg.minDescriptionLength) {
      description = byHeading.text;
      descEl = byHeading.el;
    }
    const ld = fromJsonLd();
    if (site === 'generic' && ld.description && ld.description.length > 200) description = ld.description;

    const doc = fromDocTitle();
    const titleSel = firstEl(s.title);
    const selTitle = cleanTitle(titleSel?.text ?? '');
    const ldTitle = cleanTitle(ld.title ?? '');
    const title =
      (site === 'generic' ? ldTitle || selTitle : selTitle || ldTitle) || doc.title || cleanTitle(textOf(document.querySelector('h1'))) || cleanTitle(document.title);
    const company =
      oneLine(firstEl(s.company)?.text ?? '') || ld.company || doc.company || companyNear(titleSel?.el ?? descEl) || '';
    return { title, company, description, descEl };
  };

  // Job Safety Check: short header lines (posted age, applicants, "Reposted", expiry).
  // Read-only: never clicks, so a text selection is left untouched.
  const pageInfoOf = (descEl: Element | null, descText: string): string => {
    const lines: string[] = [];
    const keep = new RegExp(cfg.pageInfoText, 'i');
    const push = (raw: string) => {
      for (const part of raw.split('\n')) {
        const l = part.replace(/\s+/g, ' ').trim();
        if (!l || l.length > 200 || !keep.test(l) || lines.includes(l) || descText.includes(l)) continue;
        if (lines.length < cfg.pageInfoMaxLines) lines.push(l);
      }
    };
    let root: Element | null = null;
    for (const q of s.metaScope ?? []) {
      root = query(q)[0] ?? null;
      if (root) break;
    }
    if (!root && descEl) {
      root = descEl;
      for (let i = 0; i < 6 && root.parentElement && root.parentElement !== document.body; i++) root = root.parentElement;
    }
    if (root) {
      for (const q of s.pageInfo ?? []) for (const el of Array.from(root.querySelectorAll(q))) push(textOf(el));
      push(textOf(root));
    }
    const ld = fromJsonLd();
    if (ld.datePosted) lines.push(`Date posted: ${ld.datePosted}`);
    if (ld.validThrough) lines.push(`Valid through: ${ld.validThrough}`);
    return lines.join('\n');
  };

  // Click "See more" buttons (each at most once). Returns true if something was clicked.
  const clicked = new WeakSet<Element>();
  const clickSeeMore = (descEl: Element | null): boolean => {
    const candidates: Element[] = [];
    for (const q of s.seeMore ?? []) candidates.push(...query(q));
    // Text-based fallback, only near the description so we never click unrelated buttons.
    if (descEl) {
      const re = new RegExp(cfg.seeMoreText, 'i');
      let scope: Element | null = descEl;
      for (let i = 0; i < 3 && scope?.parentElement; i++) scope = scope.parentElement;
      for (const b of Array.from(scope?.querySelectorAll('button, [role="button"]') ?? [])) {
        const label = `${textOf(b)}`.trim() || b.getAttribute('aria-label') || '';
        if (re.test(label)) candidates.push(b);
      }
    }
    let any = false;
    for (const b of candidates) {
      if (clicked.has(b) || (b as HTMLButtonElement).disabled) continue;
      if (b.getAttribute('aria-expanded') === 'true') continue;
      clicked.add(b);
      try {
        (b as HTMLElement).click();
        any = true;
      } catch {
        /* ignore */
      }
    }
    return any;
  };

  // Is this a job page? Allow-listed site + path, or schema.org JobPosting data.
  const path = location.pathname;
  const onJobSite = (cfg.jobSites ?? []).some((rule) => {
    const hostOk = host === rule.host || host.endsWith(`.${rule.host}`);
    if (!hostOk) return false;
    try {
      return !rule.path || new RegExp(rule.path, 'i').test(path);
    } catch {
      return false;
    }
  });
  const isJobPage = onJobSite || !!fromJsonLd().found;

  // ── 1b. Selection wins on every site: read title/company only, don't touch the page ──
  if (usedSelection) {
    const r = read();
    const pageInfo = isJobPage ? pageInfoOf(r.descEl, r.description) : '';
    return { url: location.href, site, title: r.title, company: r.company, description: selection, usedSelection: true, isJobPage, pageInfo };
  }

  // ── 2. Not a job page: don't read the page content ───────────────────────────────────
  if (!isJobPage) {
    return { url: location.href, site, title: '', company: '', description: '', usedSelection: false, isJobPage, pageInfo: '' };
  }

  // ── 3. Job page: automatic reading with "See more" + retry ─────────────────────────
  const deadline = Date.now() + cfg.retryMs;
  let r = read();
  for (;;) {
    const expanded = clickSeeMore(r.descEl);
    const good = r.description.length >= cfg.minDescriptionLength && !!r.title;
    if (!expanded && good) break;
    if (Date.now() >= deadline) break;
    await sleep(cfg.retryIntervalMs);
    const next = read();
    // Never replace a good read with a worse one (e.g. panel re-rendering).
    if (next.description.length >= r.description.length || !r.title) r = next;
  }

  return {
    url: location.href,
    site,
    title: r.title,
    company: r.company,
    description: r.description + experienceText() + keySkillsText(),
    usedSelection: false,
    isJobPage,
    pageInfo: pageInfoOf(r.descEl, r.description),
  };
}
