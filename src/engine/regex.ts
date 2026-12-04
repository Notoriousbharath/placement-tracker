/**
 * Boundary helpers. We can't use \b because tech names contain non-word characters
 * (C++, C#, .NET, Node.js). Instead we require that the match is not directly
 * preceded/followed by a letter, digit or underscore.
 */
export const B_L = '(?<![A-Za-z0-9_])';
export const B_R = '(?![A-Za-z0-9_])';

/** Marks an alias as case-sensitive (e.g. "REST", "JS", "Go"). */
export interface CaseSensitive {
  cs: RegExp;
}
export const cs = (re: RegExp): CaseSensitive => ({ cs: re });

/** Wrap a pattern with tech-safe boundaries. Case-insensitive unless wrapped in cs(). */
export function bounded(part: RegExp | CaseSensitive): RegExp {
  const re = part instanceof RegExp ? part : part.cs;
  const flags = part instanceof RegExp ? 'i' : '';
  return new RegExp(`${B_L}(?:${re.source})${B_R}`, flags);
}

/** Build an alias list: A(/react/, cs(/JS/)). */
export const A = (...parts: (RegExp | CaseSensitive)[]): RegExp[] => parts.map(bounded);

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** Compile a plain-text alias typed by the user into a boundary-safe regex. */
export function compilePlainAlias(alias: string): RegExp | null {
  const trimmed = alias.trim();
  if (!trimmed) return null;
  const src = trimmed
    .split(/\s+/)
    .map(escapeRegex)
    .join('[\\s-]*');
  return new RegExp(`${B_L}(?:${src})${B_R}`, 'i');
}

/** Return a global copy of a regex for use with matchAll. */
export const globalize = (re: RegExp) =>
  re.flags.includes('g') ? re : new RegExp(re.source, re.flags + 'g');
