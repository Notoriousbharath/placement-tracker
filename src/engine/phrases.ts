import { A } from './regex';

/**
 * Phrase rules: common JD wording that implies a skill without naming it.
 * A target is either a single skill id or an any-one-of group id ("group:<id>").
 */
export interface PhraseRule {
  id: string;
  patterns: RegExp[];
  target: string; // skill id or "group:<id>"
}

export const PHRASES: PhraseRule[] = [
  {
    id: 'scale',
    target: 'system-design',
    patterns: A(
      /(?:highly\s+)?(?:scalable|distributed|high[\s-]*traffic|high[\s-]*throughput|low[\s-]*latency|fault[\s-]*tolerant|resilient|large[\s-]*scale|high[\s-]*availability|highly[\s-]*available|high[\s-]*performance)\s+(?:and\s+\w+\s+)?(?:systems?|services?|applications?|apps|architectures?|platforms?|backends?|solutions?|apis?|web\s+applications?)/,
      /millions\s+of\s+(?:users|requests|transactions)/,
      /design(?:ing)?\s+(?:and\s+\w+\s+)?(?:scalable|robust)\b/,
      /architect(?:ing|ural)?\s+(?:decisions|design)/,
    ),
  },
  {
    id: 'auth',
    target: 'auth',
    patterns: A(
      /secure\s+(?:rest(?:ful)?\s+)?apis?/,
      /api\s+security/,
      /secur(?:e|ing)\s+(?:the\s+)?(?:applications?|endpoints?|services?)/,
      /identity\s+(?:and\s+access\s+)?management/,
      /user\s+(?:login|sign[\s-]*up|session)s?/,
      /access\s+control/,
    ),
  },
  {
    id: 'state',
    target: 'group:state-mgmt',
    patterns: A(/state[\s-]*management(?:\s+(?:libraries|library|tools|solutions))?/, /global\s+state/),
  },
  {
    id: 'cloud',
    target: 'group:cloud',
    patterns: A(
      /(?:any|major|leading|public|modern)\s+cloud(?:\s+(?:platforms?|providers?|services?))?/,
      /cloud\s+(?:platforms?|providers?|services|infrastructure|environments?|computing|technologies|deployments?|native)/,
      /cloud[\s-]*native/,
      /hyperscalers?/,
    ),
  },
  { id: 'vcs', target: 'git', patterns: A(/version\s*control(?:\s*systems?)?/, /source\s*code\s*management/, /\bscm\b/) },
  { id: 'containers', target: 'docker', patterns: A(/containeri[sz]ation/, /containeri[sz]ed\s+(?:applications?|services?|workloads?)/, /containers?/) },
  { id: 'orchestration', target: 'kubernetes', patterns: A(/container\s+orchestration/, /orchestration\s+(?:tools?|platforms?)/) },
  {
    id: 'testing',
    target: 'unit-testing',
    patterns: A(
      /unit\s+tests?/,
      /test[\s-]*driven/,
      /writing\s+(?:automated\s+)?tests/,
      /testable\s+code/,
      /testing\s+frameworks?/,
      /test\s+coverage/,
    ),
  },
  {
    id: 'payments',
    target: 'payments',
    patterns: A(/payments?\s+(?:integration|gateways?|processing|systems?|flows?|providers?)/, /integrat(?:e|ing|ion\s+of)\s+payments?/, /billing\s+(?:and\s+)?(?:subscriptions?|systems?)/, /checkout\s+flows?/, /subscriptions?\s+billing/),
  },
  { id: 'rdbms', target: 'sql', patterns: A(/relational\s+databases?/, /rdbms/, /sql\s+databases?/, /writing\s+(?:complex\s+)?queries/) },
  { id: 'nosql', target: 'group:nosql', patterns: A(/no[\s-]?sql(?:\s+databases?)?/, /document\s+(?:databases?|stores?)/) },
  {
    id: 'mq',
    target: 'group:mq',
    patterns: A(/message\s+(?:queues?|queuing|brokers?|bus)/, /event\s+streaming/, /messaging\s+(?:systems?|platforms?|queues?)/, /asynchronous\s+messaging/),
  },
  { id: 'iac', target: 'group:iac', patterns: A(/infrastructure[\s-]*as[\s-]*code/, /\biac\b/) },
  { id: 'ci', target: 'cicd', patterns: A(/(?:build|deployment|release)\s+automation/, /automated\s+deployments?/, /devops\s+(?:practices|pipelines|culture)/) },
  { id: 'spa', target: 'group:fe-framework', patterns: A(/single[\s-]*page\s+applications?/, /\bspas?\b/, /modern\s+(?:javascript\s+|js\s+|front[\s-]*end\s+)?frameworks?/, /front[\s-]*end\s+frameworks?/, /component[\s-]*based\s+(?:architecture|frameworks?|ui)/) },
  { id: 'ssr', target: 'nextjs', patterns: A(/server[\s-]*side\s+rendering/, /\bssr\b/, /static\s+site\s+generation/, /\bssg\b/) },
  { id: 'responsive', target: 'responsive', patterns: A(/(?:works?|working)\s+(?:well\s+)?(?:across|on)\s+(?:all\s+)?(?:devices|screen\s+sizes)/, /mobile[\s-]*friendly/, /cross[\s-]*device/) },
  { id: 'realtime', target: 'websockets', patterns: A(/real[\s-]*time\s+(?:communication|updates|features|data|notifications|chat|collaboration|applications?)/) },
  { id: 'e2e', target: 'group:e2e', patterns: A(/end[\s-]*to[\s-]*end\s+test(?:s|ing)?/, /\be2e\b(?:\s+test(?:s|ing)?)?/) },
  { id: 'build', target: 'group:build-tool', patterns: A(/build\s+tools?\s*(?:like|such\s+as)?(?=.*(?:maven|gradle))/, /java\s+build\s+tools?/) },
  { id: 'dsa', target: 'dsa', patterns: A(/strong\s+(?:analytical\s+and\s+)?problem[\s-]*solving/, /coding\s+(?:rounds?|challenges?|interviews?)/, /time\s+(?:and\s+space\s+)?complexity/) },
  { id: 'perf', target: 'performance', patterns: A(/optimi[sz]e\s+(?:for\s+)?(?:speed|load\s+times?|rendering)/, /fast\s+load(?:ing)?\s+times?/, /page\s+speed/, /improv(?:e|ing)\s+performance/) },
  { id: 'a11y', target: 'accessibility', patterns: A(/accessible\s+(?:uis?|user\s+interfaces?|interfaces?|web|applications?|components?)/, /inclusive\s+design/) },
  { id: 'monitoring', target: 'monitoring', patterns: A(/logging\s+and\s+monitoring/, /monitoring\s+(?:and\s+(?:alerting|logging))?\s*tools?/, /application\s+monitoring/, /alerting/) },
  { id: 'design', target: 'design-patterns', patterns: A(/software\s+design\s+principles/, /design\s+principles/) },
  { id: 'event', target: 'event-driven', patterns: A(/event[\s-]*based\s+(?:architecture|systems?)/, /asynchronous\s+(?:processing|workflows?)/) },
  { id: 'api-integration', target: 'rest-api', patterns: A(/integrat(?:e|ing)\s+(?:with\s+)?(?:third[\s-]*party|external|backend)\s+(?:apis?|services?)/, /consum(?:e|ing)\s+apis?/, /api\s+integrations?/, /backend\s+apis?/) },
  { id: 'agile', target: 'agile', patterns: A(/sprint\s+planning/, /stand[\s-]*ups?/, /iterative\s+development/) },
];
