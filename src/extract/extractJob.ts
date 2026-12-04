import type { SelectorConfig, SiteSelectors } from '../config/selectors';

export interface ExtractedJob {
  url: string;
  site: 'linkedin' | 'naukri' | 'generic';
  title: string;
  company: string;
  description: string;
  usedSelection: boolean;
}

/**
 * Injected into the active tab with chrome.scripting.executeScript({ func: extractJob, args: [SELECTORS] }).
 *
 * IMPORTANT: this function is serialised and run in the page, so it must be fully
 * self-contained — no imports, no references to outer variables.
 */
export function extractJob(cfg: SelectorConfig): ExtractedJob {
  const host = location.hostname;
  const site: ExtractedJob['site'] = /(^|\.)linkedin\.com$/.test(host)
    ? 'linkedin'
    : /(^|\.)naukri\.com$/.test(host)
      ? 'naukri'
      : 'generic';
  const s: SiteSelectors = cfg[site];

  const textOf = (el: Element | null): string => {
    if (!el) return '';
    const t = (el as HTMLElement).innerText ?? el.textContent ?? '';
    return t.replace(/\n{3,}/g, '\n\n').trim();
  };
  const first = (list: string[], minLen = 1): string => {
    for (const q of list) {
      try {
        for (const el of Array.from(document.querySelectorAll(q))) {
          const t = textOf(el);
          if (t.length >= minLen) return t;
        }
      } catch {
        /* invalid selector in this browser — skip */
      }
    }
    return '';
  };
  const oneLine = (t: string) => t.split('\n').map((x) => x.trim()).filter(Boolean)[0] ?? '';

  // Structured data (schema.org JobPosting) — present on many career sites.
  let ld: { title?: string; company?: string; description?: string } = {};
  try {
    for (const script of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
      const data = JSON.parse(script.textContent || 'null');
      const items: unknown[] = Array.isArray(data) ? data : data?.['@graph'] ?? [data];
      for (const item of items) {
        const it = item as Record<string, any>;
        if (it && it['@type'] === 'JobPosting') {
          const doc = new DOMParser().parseFromString(String(it.description ?? ''), 'text/html');
          doc.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
          doc.querySelectorAll('p, li, div, h1, h2, h3, h4, ul, ol').forEach((el) => el.append('\n'));
          doc.querySelectorAll('li').forEach((li) => li.prepend('- '));
          ld = {
            title: it.title,
            company: typeof it.hiringOrganization === 'object' ? it.hiringOrganization?.name : it.hiringOrganization,
            description: (doc.body.textContent ?? '').replace(/\n\s*\n\s*\n+/g, '\n\n').trim(),
          };
        }
      }
    }
  } catch {
    /* malformed JSON-LD — ignore */
  }

  const title = oneLine(first(s.title)) || ld.title || oneLine(document.title);
  const company = oneLine(first(s.company)) || ld.company || '';
  let description = first(s.description, site === 'generic' ? 300 : 50);
  if (site === 'generic' && ld.description && ld.description.length > 200) description = ld.description;

  // Naukri "Key Skills" chips.
  if (s.keySkills?.length) {
    const chips = new Set<string>();
    for (const q of s.keySkills) {
      try {
        document.querySelectorAll(q).forEach((el) => {
          const t = textOf(el).replace(/\s+/g, ' ');
          if (t && t.length <= 40 && !/key\s*skills/i.test(t)) chips.add(t);
        });
      } catch {
        /* skip */
      }
      if (chips.size) break;
    }
    if (chips.size) description += `\n\nKey Skills\n${[...chips].join(', ')}`;
  }

  // A text selection (> threshold) wins — works on any job site.
  const selection = (window.getSelection()?.toString() ?? '').trim();
  const usedSelection = selection.length > cfg.minSelectionLength;
  if (usedSelection) description = selection;

  return { url: location.href, site, title, company, description, usedSelection };
}
