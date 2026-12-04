import { STOPWORDS } from './stopwords';
import type { Segment } from './sections';
import { segmentAt } from './sections';

/**
 * Finds tech-looking terms that are NOT in the dictionary (e.g. "Apache Camel", "Keycloak",
 * "Liquibase", "Log4j", "SOAP") so the user can see everything the JD mentions.
 */

const VENDOR_MULTI =
  /(?<![A-Za-z0-9_])(Apache|Spring|AWS|Amazon|Azure|Google|Microsoft|Oracle|IBM|Red\s+Hat|Adobe|Atlassian|HashiCorp|Netflix|Eclipse|JetBrains|Meta|Salesforce|SAP|Apple)\s+([A-Z][A-Za-z0-9.+#/-]*(?:\s+[A-Z][A-Za-z0-9.+#/-]*)?)/g;

/** Vendors whose "<Vendor> <Name>" is practically always a developer tool. */
const DEV_VENDORS = /^(?:Apache|Spring|AWS|Azure|HashiCorp|Eclipse|JetBrains)$/;
/**
 * Product companies: "<Vendor> <Product>" is only a skill when the product is a known dev tool
 * ("Google BigQuery" yes; "Google Chat", "Google DeepMind" no).
 */
const VENDOR_DEV_PRODUCTS: Record<string, RegExp> = {
  Google: /^(?:Cloud(?:\s+\w+)?|BigQuery|Kubernetes\s+Engine|Pub\/Sub|Firebase|Apigee|Dataflow|Dataproc|Spanner|Bigtable|Guava|Closure(?:\s+Compiler)?|Lighthouse|Test|Protocol\s+Buffers|Analytics|Tag\s+Manager|Maps\s+(?:API|SDK|Platform)|Workspace\s+APIs?|Apps\s+Script|Colab|Vertex(?:\s+AI)?|Gemini\s+API)$/i,
  Microsoft: /^(?:SQL\s+Server|Power\s+(?:BI|Apps|Automate|Platform)|Graph(?:\s+API)?|Dynamics(?:\s+365)?|Fabric|Entra(?:\s+ID)?|Intune|Visual\s+Studio|Exchange\s+Server|Azure(?:\s+\w+)?|Playwright)$/i,
  Amazon: /^(?:Web\s+Services|S3|EC2|Redshift|Kinesis|SQS|SNS|DynamoDB|Aurora|Bedrock|SageMaker|ECS|EKS|RDS|CloudFront|Lambda|MSK|OpenSearch|Athena|Glue|EMR|Cognito|API\s+Gateway)$/i,
  Oracle: /^(?:Database|Cloud(?:\s+\w+)?|WebLogic|Forms|Fusion|E-?Business\s+Suite|APEX|Exadata|GoldenGate)$/i,
  IBM: /^(?:MQ|Db2|WebSphere(?:\s+\w+)?|Cloud|Integration\s+Bus|DataPower|Cognos|Mainframe)$/i,
  'Red Hat': /^(?:OpenShift|Enterprise\s+Linux|Fuse|JBoss(?:\s+\w+)?|Ansible|AMQ|Quarkus)$/i,
  Adobe: /^(?:Experience\s+Manager|AEM|Analytics|Target|Commerce|Campaign)$/i,
  Atlassian: /^(?:Jira|Confluence|Bitbucket|Bamboo)$/i,
  Netflix: /^(?:OSS|Eureka|Zuul|Hystrix|Conductor)$/i,
  Meta: /^(?:Llama(?:\s+\d)?|React|GraphQL|PyTorch)$/i,
  Salesforce: /^(?:Apex|Lightning(?:\s+\w+)?|Commerce\s+Cloud|Marketing\s+Cloud|Service\s+Cloud|Sales\s+Cloud|CPQ|MuleSoft)$/i,
  SAP: /^(?:ABAP|HANA|Fiori|S\/4\s*HANA|BTP|CPI|PI\/PO|UI5)$/i,
  Apple: /^(?:Swift(?:UI)?|Xcode|Core\s+Data|CloudKit|ARKit)$/i,
};
const TOKEN = /(?<![A-Za-z0-9_@])[A-Za-z][A-Za-z0-9]*(?:[.+#-][A-Za-z0-9]+)*[+#]*(?![A-Za-z0-9_@])/g;
const URLS_EMAILS = /\b(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+|\b[\w-]+\.(?:com|in|org|net|io|co|ai|dev)\b\S*/gi;
const NOT_TECH_DIGIT = /^\d+(?:st|nd|rd|th|k|yrs?|years?|lpa|x|am|pm|d|h|m|hrs?|days?|months?|weeks?)$/i;
const NOT_TECH_DOTTED = /^(?:e\.g|i\.e|u\.s|u\.k|b\.e|b\.tech|m\.tech|b\.sc|m\.sc|ph\.d|v\d+(?:\.\d+)*|\d+(?:\.\d+)+)$/i;

/** Words right before a capitalised term that suggest a tool ("experience with Keycloak"). */
const STRONG_CUES = new Set(['with', 'using', 'via', 'including', 'like', 'to', 'leveraging']);
/** "and"/"or" only count when the term sits next to something already accepted or known. */
const LIST_CUES = new Set(['and', 'or']);
/** Industry labels written in CamelCase: FinTech, EdTech, HealthTech, ClimateTech… */
const DOMAIN_TECH =
  /^(?:fin|ed|health|insur|prop|reg|ad|mar|agri|legal|clean|food|bio|deep|climate|gov|hr|travel|retail|auto|space|med|fem|sport|music|pet|wealth|money|realestate)tech$/i;
const NON_TECH_SENTENCE =
  /\b(?:report(?:ing|s)?\s+to|located|office|offices|based\s+(?:in|out\s+of)|contact|reach\s+out|apply|headquarter(?:s|ed)|clients?\s+(?:like|include)|customers?\s+(?:like|include)|brands?\s+like|companies\s+like|backed\s+by|funded\s+by|investors?|founded\s+by|partnered\s+with|recogni[sz]ed\s+by|featured\s+in)\b/i;

export interface UnknownTechOptions {
  /** Character spans already matched by the dictionary, phrases or custom skills. */
  knownSpans: [number, number][];
  /** All dictionary aliases, used to reject terms that the dictionary already understands. */
  aliases: RegExp[];
  /** Extra words to exclude, e.g. the company name and job title words. */
  exclude?: string[];
  segments: Segment[];
  limit?: number;
}

const overlaps = (spans: [number, number][], s: number, e: number) => spans.some(([a, b]) => s < b && e > a);

/**
 * strong: unmistakably technical by shape (Socket.IO, Log4j, OAuth2) — accepted anywhere.
 * shape:  CamelCase or ACRONYM (SonarQube, LDAP) — accepted only in a tech sentence or a list.
 * weak:   plain Capitalised word (Keycloak) — needs a cue word or list position, see below.
 */
function isTechy(token: string): 'strong' | 'shape' | 'weak' | null {
  if (token.length < 2 || token.length > 30) return null;
  const lower = token.toLowerCase();
  if (STOPWORDS.has(lower)) return null;
  if (/^\d+$/.test(token)) return null;
  if (NOT_TECH_DOTTED.test(token)) return null;
  if (DOMAIN_TECH.test(token)) return null;

  if (/[.+#]/.test(token) && /[A-Za-z]{2}/.test(token)) return 'strong'; // Socket.IO, Vue.js
  if (/[A-Za-z]/.test(token) && /\d/.test(token) && !NOT_TECH_DIGIT.test(token)) return 'strong'; // Log4j, OAuth2
  if (/[a-z][A-Z]/.test(token) || /^[A-Z]{2,}[a-z]{2,}/.test(token)) return 'shape'; // GraphQL, SonarQube, JUnit
  if (/^[A-Z]{2,6}s?$/.test(token)) return 'shape'; // LDAP, SOAP, XML
  if (/^[A-Z][a-z]{2,}$/.test(token)) return 'weak'; // Keycloak, Liquibase (needs context)
  return null;
}

/** Part of a multi-word proper noun ("Southeast Asia", "Braintrust Network", "Tata Consultancy")? */
function inProperNoun(text: string, start: number, end: number): boolean {
  const next = /^[ ]+([A-Z][a-z]+)/.exec(text.slice(end, end + 30))?.[1];
  const prev = /([A-Z][a-z]+)[ ]+$/.exec(text.slice(Math.max(0, start - 30), start))?.[1];
  const capWord = (w?: string) => !!w && !STOPWORDS.has(w.toLowerCase());
  return capWord(next) || (capWord(prev) && !isSentenceStart(text, start - (prev?.length ?? 0) - 1));
}

function isSentenceStart(text: string, index: number): boolean {
  for (let i = index - 1; i >= 0; i--) {
    const ch = text[i];
    if (ch === ' ') continue;
    return /[\n.!?:\-*(]/.test(ch);
  }
  return true;
}

function inListContext(text: string, start: number, end: number): boolean {
  return /^\s*[,/|&]/.test(text.slice(end, end + 3)) || /[,/|&(]\s*$/.test(text.slice(Math.max(0, start - 3), start));
}

export function detectUnknownTech(rawText: string, opts: UnknownTechOptions): string[] {
  const limit = opts.limit ?? 15;
  // Blank out URLs/emails but keep offsets identical.
  const text = rawText.replace(URLS_EMAILS, (m) => ' '.repeat(m.length));
  const exclude = new Set((opts.exclude ?? []).flatMap((w) => w.toLowerCase().split(/[^a-z0-9.+#]+/)).filter((w) => w.length > 1));

  const fullyKnown = (term: string) =>
    opts.aliases.some((re) => {
      const m = term.match(re);
      return !!m && m[0].length === term.length;
    });

  const found: { term: string; index: number }[] = [];
  const multiSpans: [number, number][] = [];

  // Segments that contain at least one known skill — weak (plain Capitalised) terms need this.
  const techSegments = new Set<Segment>();
  for (const [s] of opts.knownSpans) {
    const sg = segmentAt(opts.segments, s);
    if (sg) techSegments.add(sg);
  }

  // 1) Vendor-prefixed multi-word terms: "Apache Camel", "AWS Glue". Product names from product
  //    companies ("Google Chat", "Google DeepMind") are consumed but not reported.
  for (const m of text.matchAll(VENDOR_MULTI)) {
    const vendor = m[1].replace(/\s+/g, ' ');
    const start = m.index!;
    const fullEnd = start + m[0].length;
    // Product words. A word ending in punctuation ends the name ("Apache Camel. Experience…" →
    // "Camel"); trailing stop-words are dropped ("Google Cloud experience" → "Cloud").
    const words: string[] = [];
    for (const raw of m[2].split(/\s+/)) {
      const w = raw.replace(/[.,;:/-]+$/, '');
      if (w) words.push(w);
      if (w !== raw) break;
    }
    while (words.length && STOPWORDS.has(words[words.length - 1].toLowerCase())) words.pop();
    if (!words.length) continue;

    let product = words.join(' ');
    if (!DEV_VENDORS.test(vendor)) {
      const allow = VENDOR_DEV_PRODUCTS[vendor];
      if (allow?.test(product)) {
        // full product matched
      } else if (words.length > 1 && allow?.test(words[0])) {
        product = words[0];
      } else {
        multiSpans.push([start, fullEnd]); // consume "Google DeepMind" so "DeepMind" isn't reported alone
        continue;
      }
    }
    const term = `${vendor} ${product}`;
    const end = start + term.length;
    if (fullyKnown(term)) continue;
    // Skip if a single known match already covers the whole term.
    if (opts.knownSpans.some(([a, b]) => a <= start && b >= end)) continue;
    multiSpans.push([start, end]);
    found.push({ term, index: start });
  }

  // 2) Single tokens. Strong ones first (they also mark their sentence as "techy").
  const shaped: { token: string; start: number; end: number }[] = [];
  const weak: { token: string; start: number; end: number }[] = [];
  for (const m of text.matchAll(TOKEN)) {
    const token = m[0];
    const start = m.index!;
    const end = start + token.length;
    if (overlaps(opts.knownSpans, start, end) || overlaps(multiSpans, start, end)) continue;
    const kind = isTechy(token);
    if (!kind) continue;
    if (exclude.has(token.toLowerCase())) continue;
    if (kind === 'weak') weak.push({ token, start, end });
    else if (kind === 'shape') shaped.push({ token, start, end });
    else if (!fullyKnown(token)) found.push({ term: token, index: start });
  }
  for (const f of found) {
    const sg = segmentAt(opts.segments, f.index);
    if (sg) techSegments.add(sg);
  }

  const nearAccepted = (start: number) =>
    found.some((f) => f.index < start && start - (f.index + f.term.length) <= 8) ||
    opts.knownSpans.some(([, b]) => b <= start && start - b <= 8);

  // 3) CamelCase / ACRONYM terms need a tech sentence or a list position ("POS" in a retail
  //    pitch is dropped; "LDAP, SAML" next to Java is kept).
  for (const w of shaped) {
    const sg = segmentAt(opts.segments, w.start);
    if (!sg || NON_TECH_SENTENCE.test(sg.text)) continue;
    const ok = techSegments.has(sg) || (inListContext(text, w.start, w.end) && nearAccepted(w.start));
    if (!ok || fullyKnown(w.token)) continue;
    found.push({ term: w.token, index: w.start });
    techSegments.add(sg);
  }
  found.sort((a, b) => a.index - b.index);

  // 4) Plain Capitalised words ("Keycloak") need more: never part of a multi-word proper noun
  //    ("Southeast Asia"), and either a cue word right before ("with Keycloak") or a list
  //    position next to something already known ("Java, Keycloak").
  // Plain English words appear in lower case elsewhere in the JD ("content", "chat"); tool names don't.
  const lowerWords = new Set(text.match(/(?<![A-Za-z])[a-z]{3,}(?![A-Za-z])/g) ?? []);
  for (const w of weak) {
    const sg = segmentAt(opts.segments, w.start);
    if (!sg || NON_TECH_SENTENCE.test(sg.text)) continue;
    if (lowerWords.has(w.token.toLowerCase())) continue;
    const list = inListContext(text, w.start, w.end);
    if (inProperNoun(text, w.start, w.end)) continue;
    const prevWord = /([A-Za-z']+)\W*$/.exec(text.slice(Math.max(0, w.start - 20), w.start))?.[1]?.toLowerCase();
    const midSentence = !isSentenceStart(text, w.start);
    const strongCue = !!prevWord && STRONG_CUES.has(prevWord) && midSentence;
    const listCue =
      ((!!prevWord && LIST_CUES.has(prevWord)) || list) && (nearAccepted(w.start) || techSegments.has(sg));
    if (!(strongCue || listCue) || fullyKnown(w.token)) continue;
    found.push({ term: w.token, index: w.start });
    found.sort((a, b) => a.index - b.index);
  }

  found.sort((a, b) => a.index - b.index);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const f of found) {
    const key = f.term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f.term);
    if (out.length >= limit) break;
  }
  return out;
}
