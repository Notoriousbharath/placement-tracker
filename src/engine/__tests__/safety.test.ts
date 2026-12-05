import { describe, expect, it } from 'vitest';
import { analyzeJob } from '../index';
import { checkSafety, freshnessLine, parseFreshness, parseSalaries, safetyBadge, type SafetyInput } from '../safety';
import { DEFAULT_PROFILE } from '../../storage/defaults';
import { jobsToCsv, upsertJob } from '../../storage/jobs';
import { findRepost, hamming, makeSeenRecord, simHash, upsertSeen, type SeenRecord } from '../../storage/seen';

const NOW = Date.parse('2026-12-05T10:00:00Z');
const DAY = 86_400_000;

/** Run the safety check the way the popup does (skill count from the matching engine). */
function check(text: string, opts: Partial<SafetyInput> = {}) {
  const a = analyzeJob({ text, title: opts.title, company: opts.company }, DEFAULT_PROFILE);
  return checkSafety({ text, skillsFound: a.requirements.length, now: NOW, ...opts });
}
const ids = (r: ReturnType<typeof check>) => r.flags.map((f) => f.id);

// ───────────────────────────── fixtures ─────────────────────────────

const SCAM_JD = `Work From Home – Data Entry Executive (Freshers Welcome)

URGENT HIRING!!! Earn ₹3000 per day from home with just your mobile phone.
No interview, direct joining. 100% job guarantee for all candidates.
Selected candidates must pay a one-time registration fee of Rs. 999 (refundable) to confirm their seat.
LIMITED SEATS — apply now! Joining today itself.
Contact HR on WhatsApp: +91 98765 43210 or send your details to hr.dataentry2026@gmail.com`;

const LEGIT_JD = `About Razorpay
Razorpay is a payments company that helps businesses accept, process and disburse payments.

Role: Software Engineer II – Backend (Java)
Location: Bengaluru (Hybrid)

What you will do
- Design, build and operate Java and Spring Boot microservices for our payment gateway
- Own REST APIs consumed by thousands of merchants, with a focus on reliability and latency
- Work with PostgreSQL, Redis and Kafka; write clean, well-tested code with JUnit
- Participate in design reviews, on-call rotations and incident post-mortems
- Mentor interns and collaborate with product, QA and SRE teams

What we are looking for
- 3-5 years of experience building backend systems in Java
- Strong understanding of data structures, OOP and system design
- Experience with Docker and AWS is a plus

Compensation: ₹ 18 – 26 LPA plus ESOPs. Immediate joiners preferred.

Our hiring process has three interview rounds. We never ask for a registration fee or security deposit at any stage of hiring.
Apply through our careers page; we will respond within two weeks.`;

const SALARY_JD = `Graduate Trainee – Sales Associate (Freshers)
Experience: 0-1 years.
CTC: 25 - 30 LPA for freshers! Incentive range 2 - 20 LPA. Unlimited earning potential.
Work in our Mumbai office selling insurance products to walk-in customers. Good communication in English and Hindi required.
Training will be provided by our senior managers for the first month.`;

const TALENT_POOL_JD = `Software Engineer – Talent Community (Java / React)

We are always hiring great engineers. This is a general application for our talent pool:
we review profiles here for future opportunities across our engineering teams in Hyderabad and Chennai.
- Experience with Java, Spring Boot, React and TypeScript
- Comfortable with Git, REST APIs and SQL databases
- 2-6 years of professional software development experience
We will reach out when a matching opening is available. Thank you for your interest in Globex Systems.`;

// ───────────────────────────── red flags ─────────────────────────────

describe('Job Safety Check — red flags', () => {
  it('realistic scam JD → High risk with fee, scam, contact and quality flags', () => {
    const r = check(SCAM_JD, { title: 'Data Entry Executive', company: '' });
    expect(r.level).toBe('high');
    expect(ids(r)).toEqual(
      expect.arrayContaining([
        'fee', 'no-interview', 'guarantee', 'easy-money', 'limited-seats', 'chat-contact', 'personal-email',
        'shouting', 'urgency', 'no-company',
      ]),
    );
    expect(r.flags.find((f) => f.id === 'fee')!.message).toMatch(/registration fee/i);
    expect(r.flags.find((f) => f.id === 'personal-email')!.message).toContain('hr.dataentry2026@gmail.com');
    expect(safetyBadge(r.level, r.flags.length)).toBe(`🚩 High risk (${r.flags.length})`);
  });

  it('a fee request alone is High risk', () => {
    const r = checkSafety({
      text: LEGIT_JD + '\nShortlisted candidates pay a training fee of ₹2,500 before joining.',
      company: 'Razorpay',
      skillsFound: 8,
      now: NOW,
    });
    expect(ids(r)).toEqual(['fee']);
    expect(r.level).toBe('high');
  });

  it('legit JD (with a "we never charge a fee" disclaimer and fresh page info) → no red flags', () => {
    const r = check(LEGIT_JD, {
      title: 'Software Engineer II – Backend',
      company: 'Razorpay',
      pageInfo: 'Bengaluru, Karnataka · 3 days ago · 45 applicants',
    });
    expect(r.flags).toEqual([]);
    expect(r.level).toBe('ok');
    expect(safetyBadge(r.level, 0)).toBe('✅ No red flags');
    expect(r.freshness.label).toBe('fresh');
    expect(freshnessLine(r.freshness)).toBe('🕒 Posted 3 days ago · 45 applicants');
  });

  it('misleading salary: fresher with 25-30 LPA, 10× range, "unlimited earning"', () => {
    const r = check(SALARY_JD, { title: 'Graduate Trainee – Sales Associate', company: 'Bharat Insure' });
    expect(ids(r)).toEqual(expect.arrayContaining(['fresher-salary', 'wide-salary', 'unlimited-pay']));
    expect(r.flags.find((f) => f.id === 'fresher-salary')!.message).toContain('25 - 30 LPA');
    expect(r.level).toBe('high'); // 3+ flags
  });

  it('big round salary with almost no role details', () => {
    const r = check('Hiring Manager. Salary ₹1,00,000 per month. Send CV.', { company: 'Acme' });
    expect(ids(r)).toContain('round-salary');
  });

  it('expired banner in the page info', () => {
    const r = check(LEGIT_JD, { company: 'Razorpay', pageInfo: 'No longer accepting applications' });
    expect(ids(r)).toEqual(['expired']);
    expect(r.flags[0].message).toBe('Possibly closed — the page says "No longer accepting applications"');
    expect(r.level).toBe('caution');
    expect(safetyBadge(r.level, 1)).toBe('⚠️ 1 possible red flag');
  });

  it('Naukri "job has expired" and a past JSON-LD validThrough', () => {
    expect(ids(check(LEGIT_JD, { company: 'Razorpay', pageInfo: 'This job has expired' }))).toEqual(['expired']);
    expect(ids(check(LEGIT_JD, { company: 'Razorpay', pageInfo: 'Valid through: 2026-10-01' }))).toEqual(['expired']);
    expect(ids(check(LEGIT_JD, { company: 'Razorpay', pageInfo: 'Valid through: 2027-01-31' }))).toEqual([]);
  });

  it('talent-pool JD → ghost-job flag and "Possible ghost job" freshness', () => {
    const r = check(TALENT_POOL_JD, { company: 'Globex Systems' });
    expect(ids(r)).toEqual(['talent-pool']);
    expect(r.freshness.label).toBe('ghost');
    expect(r.flags[0].message).toMatch(/^Talent-pool wording .* possibly not a current opening$/);
  });

  it('never says "fake"', () => {
    for (const r of [check(SCAM_JD), check(SALARY_JD), check(TALENT_POOL_JD)]) {
      for (const f of r.flags) expect(f.message.toLowerCase()).not.toContain('fake');
    }
  });

  it('does not flag ordinary tech words ("testing pyramid", "deposit API", single "immediate joiner")', () => {
    const r = check(
      LEGIT_JD + '\nYou will improve our testing pyramid and the deposit API for merchants.',
      { company: 'Razorpay' },
    );
    expect(r.flags).toEqual([]);
  });
});

// ───────────────────────────── salary parsing ─────────────────────────────

describe('parseSalaries', () => {
  it('reads LPA ranges, lakhs, monthly ₹, annual ₹ and USD', () => {
    expect(parseSalaries('CTC 12 - 18 LPA')).toMatchObject([{ currency: 'INR', min: 12, max: 18 }]);
    expect(parseSalaries('3-5 Lacs P.A.')).toMatchObject([{ min: 3, max: 5 }]);
    expect(parseSalaries('₹ 25,000 - 40,000 per month')).toMatchObject([{ min: 3, max: 4.8 }]);
    expect(parseSalaries('Rs 30k pm')).toMatchObject([{ min: 3.6, max: 3.6 }]);
    expect(parseSalaries('₹ 12,00,000 per annum')).toMatchObject([{ min: 12, max: 12, round: true }]);
    expect(parseSalaries('$120,000 - $150,000')).toMatchObject([{ currency: 'USD', min: 120000, max: 150000 }]);
    expect(parseSalaries('$90k-$120k')).toMatchObject([{ currency: 'USD', min: 90000, max: 120000 }]);
    expect(parseSalaries('3-5 years of experience, 20 engineers')).toEqual([]);
  });
});

// ───────────────────────────── freshness ─────────────────────────────

describe('freshness from page info', () => {
  it('LinkedIn: old reposted job with many applicants → Possible ghost job', () => {
    const r = check(LEGIT_JD, { company: 'Razorpay', pageInfo: 'Pune · Reposted 2 months ago · Over 100 applicants' });
    expect(r.freshness).toMatchObject({ ageDays: 60, applicants: 100, reposted: true, label: 'ghost' });
    expect(freshnessLine(r.freshness)).toBe('🕒 Posted 2 months ago · Over 100 applicants · Reposted');
    expect(ids(r)).toEqual(['old-post', 'reposted']);
    expect(r.level).toBe('caution');
  });

  it('1 month ago + over 100 applicants → Ageing (not over 45 days)', () => {
    const r = check(LEGIT_JD, { company: 'Razorpay', pageInfo: '1 month ago · Over 100 applicants' });
    expect(r.freshness.label).toBe('ageing');
    expect(freshnessLine(r.freshness)).toBe('🕒 Posted 1 month ago · Over 100 applicants');
    expect(r.flags).toEqual([]);
  });

  it('fresh post with many applicants is Ageing', () => {
    expect(check(LEGIT_JD, { company: 'Razorpay', pageInfo: '2 days ago · 200+ applicants' }).freshness.label).toBe('ageing');
  });

  it('Naukri stats: "Posted: 30+ days ago", "Openings: 1", "Applicants: 100+"', () => {
    const f = parseFreshness('Posted: 30+ days ago\nOpenings: 1\nApplicants: 100+', NOW);
    expect(f).toMatchObject({ ageDays: 30, applicants: 100, applicantsText: '100+ applicants', postedText: 'Posted 30+ days ago' });
  });

  it('JSON-LD date posted, "Posted today", "1 week ago" and no info', () => {
    expect(parseFreshness('Date posted: 2026-09-01', NOW).ageDays).toBe(95);
    expect(parseFreshness('Posted today', NOW)).toMatchObject({ ageDays: 0, postedText: 'Posted today' });
    expect(parseFreshness('Bengaluru · 1 week ago', NOW)).toMatchObject({ ageDays: 7, postedText: 'Posted 1 week ago' });
    expect(parseFreshness('Apply today!', NOW).ageDays).toBeNull();
    const none = check(LEGIT_JD, { company: 'Razorpay' });
    expect(none.freshness.label).toBe('unknown');
    expect(freshnessLine(none.freshness)).toBe('🕒 Posting date not shown');
  });
});

// ───────────────────────────── repost tracking ─────────────────────────────

describe('repost tracking (seen records)', () => {
  const JD_V1 = LEGIT_JD;
  // The same job re-listed: one sentence edited, a line added.
  const JD_V2 = LEGIT_JD.replace('we will respond within two weeks', 'we usually respond within ten days') + '\nWork from office 3 days a week.';

  const view = (url: string, text: string, now: number, pageInfo = '', title = 'Software Engineer II - Backend', company = 'Razorpay Software Pvt Ltd') => {
    const f = parseFreshness(pageInfo, now);
    return makeSeenRecord({ url, title, company, text, ...f }, now);
  };

  it('near-identical JDs have close fingerprints; different JDs do not', () => {
    expect(hamming(simHash(JD_V1), simHash(JD_V2))).toBeLessThanOrEqual(8);
    expect(hamming(simHash(JD_V1), simHash(TALENT_POOL_JD))).toBeGreaterThan(8);
  });

  it('the same job seen again under a new job ID → "Possibly reposted — you first saw this on <date>"', () => {
    const t1 = NOW - 30 * DAY;
    let seen: SeenRecord[] = [];
    const first = view('https://www.linkedin.com/jobs/view/4011111111/?trk=x', JD_V1, t1, '1 week ago');
    expect(findRepost(seen, first)).toBeNull();
    seen = upsertSeen(seen, first);

    const second = view(
      'https://www.linkedin.com/jobs/search/?currentJobId=4022222222',
      JD_V2,
      NOW,
      '2 days ago',
      'Software Engineer II – Backend (Urgent Hiring)',
      'Razorpay Software Private Limited',
    );
    const firstSeen = findRepost(seen, second);
    expect(firstSeen).toBe(t1);

    const r = check(JD_V2, { company: 'Razorpay', pageInfo: '2 days ago', repostFirstSeen: firstSeen });
    expect(r.flags.map((f) => f.message)).toEqual(['Possibly reposted — you first saw this on 5 Nov 2026']);
    expect(r.freshness).toMatchObject({ reposted: true, label: 'ghost' });
    expect(freshnessLine(r.freshness)).toBe('🕒 Posted 2 days ago · Reposted');
  });

  it('same job ID with a fresher posted date is a repost; just re-opening it is not', () => {
    const t1 = NOW - 20 * DAY;
    const seen = upsertSeen([], view('https://www.linkedin.com/jobs/view/4033333333/', JD_V1, t1, '1 week ago'));
    // Re-opened 20 days later, still showing the original age (27 days → "3 weeks ago")
    expect(findRepost(seen, view('https://www.linkedin.com/jobs/view/4033333333/', JD_V1, NOW, '3 weeks ago'))).toBeNull();
    // Re-opened and now "1 day ago": posted date moved forward by ~26 days
    expect(findRepost(seen, view('https://www.linkedin.com/jobs/view/4033333333/', JD_V1, NOW, '1 day ago'))).toBe(t1);
    // Coarse "1 month ago" twice, 10 days apart, is not a repost
    const s2 = upsertSeen([], view('https://www.linkedin.com/jobs/view/4044444444/', JD_V1, NOW - 10 * DAY, '1 month ago'));
    expect(findRepost(s2, view('https://www.linkedin.com/jobs/view/4044444444/', JD_V1, NOW, '1 month ago'))).toBeNull();
  });

  it('a different company, a different role or a different JD is not a repost', () => {
    const seen = upsertSeen([], view('https://www.linkedin.com/jobs/view/4011111111/', JD_V1, NOW - DAY));
    expect(findRepost(seen, view('https://www.linkedin.com/jobs/view/4099999999/', JD_V1, NOW, '', undefined, 'Globex'))).toBeNull();
    expect(findRepost(seen, view('https://www.linkedin.com/jobs/view/4099999999/', JD_V1, NOW, '', 'Data Analyst'))).toBeNull();
    expect(findRepost(seen, view('https://www.linkedin.com/jobs/view/4099999999/', TALENT_POOL_JD, NOW))).toBeNull();
  });

  it('keeps the first-seen date on re-views and caps the list at 2000 (oldest removed first)', () => {
    const a = view('https://www.linkedin.com/jobs/view/4011111111/', JD_V1, NOW - 5 * DAY, '1 week ago');
    let seen = upsertSeen([], a);
    seen = upsertSeen(seen, view('https://www.linkedin.com/jobs/view/4011111111/', JD_V1, NOW, '2 weeks ago'));
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ firstSeen: NOW - 5 * DAY, lastSeen: NOW, postedAt: NOW - 12 * DAY });

    const many: SeenRecord[] = Array.from({ length: 2000 }, (_, i) => ({ ...a, key: `k${i}`, jobId: `k${i}`, lastSeen: i }));
    const capped = upsertSeen(many, { ...a, key: 'new', jobId: 'new', lastSeen: 5000 });
    expect(capped).toHaveLength(2000);
    expect(capped.some((r) => r.key === 'k0')).toBe(false);
    expect(capped.some((r) => r.key === 'new')).toBe(true);
  });
});

// ───────────────────────────── saved jobs / CSV ─────────────────────────────

describe('saved jobs keep a safety snapshot', () => {
  it('upsertJob stores the safety level/flags and the CSV has Safety and Freshness columns', () => {
    const a = analyzeJob({ text: SCAM_JD }, DEFAULT_PROFILE);
    const { job } = upsertJob(
      [],
      { url: 'https://example.com/jobs/1', title: 'Data Entry', company: '', description: SCAM_JD, status: 'Saved', pageInfo: '3 weeks ago' },
      a,
      NOW,
    );
    expect(job.safety?.level).toBe('high');
    expect(job.safety?.freshness).toBe('ageing');
    const csv = jobsToCsv([job]);
    const [header, row] = csv.replace(/^﻿/, '').split('\r\n');
    expect(header).toContain('Warnings,Safety,Freshness,URL');
    expect(row).toMatch(/High risk \(\d+ possible red flags\): Asks for a fee/);
    expect(row).toContain('Ageing — Posted 3 weeks ago');
  });
});
