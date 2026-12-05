# Placement Tracker

A Chrome extension that reads a job post (LinkedIn, Naukri or any site), tells you **how ready you are as a %**, lists the skills you're missing, tells you **what to learn**, and tracks your applications.

- **No AI, no API calls, no backend.** A rule-based engine runs locally in the popup.
- All data lives in `chrome.storage.local` on your machine.
- Permissions: `activeTab`, `scripting`, `storage` only. Nothing runs on pages until you click the icon.

## Install (load unpacked)

You need Node.js 18+.

```bash
npm install
npm run build        # type-checks, then builds into dist/
```

Then in Chrome (Edge and Brave work the same way):

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top-right toggle)
3. Click **Load unpacked** and select the **`dist/`** folder
4. Pin "Placement Tracker" from the puzzle-piece menu

After changing code, run `npm run build` again and click the ↻ reload button on the extension card.

## Using it

1. Open a job post and click the extension icon. Pages are scored automatically only on job sites:
   - LinkedIn `/jobs/` pages (not the feed or profiles) and Naukri job listings
   - Indeed, Glassdoor, foundit, Instahyre, Wellfound, Cutshort, hirist, iimjobs, Shine, Monster and Internshala
   - Lever, Greenhouse, Workday (`myworkdayjobs.com`), SmartRecruiters and Ashby
   - any page with schema.org `JobPosting` data (most company career pages have it)

   On any other page the popup says **"This doesn't look like a job page."** and offers **Paste JD** (or select the JD text and click the icon again). The list is `JOB_SITES` in [`src/config/selectors.ts`](src/config/selectors.ts).
2. The popup shows:
   - a **score ring** coloured by verdict: **Ready - apply** (75%+), **Almost there** (50–74%), **Not yet - upskill first** (<50%)
   - the experience line, e.g. `Asks 3–5 yrs · you have 3`
   - skill chips: **I have** (green), **Partial** (yellow), **Missing — required** (red), **Missing — nice to have** (amber), and **Other tech mentioned** (grey). Click a grey chip to **+ Add to my skills** or **+ Track as skill**.
   - **What to learn**, with a tip for each missing skill (required first)
   - a status dropdown and **Save to tracker**. If the job is already saved, it's updated instead of duplicated.
3. **Any site:** select the job description text on the page (more than 150 characters), then click the icon. The selection is always analysed, on every site, instead of the page.
4. **Fallback:** if nothing could be read, paste the JD into the popup. You can also use **Edit / paste JD** at any time.
5. **Open tracker** shows:
   - stat cards
   - the jobs table, with status filters, search and sorting by score or date
   - the **Learn these next** panel: the skills missing most often across saved jobs (required = 2 pts, nice-to-have = 1, Rejected jobs ignored)
   - **Export CSV**
   - **My profile**: years of experience, searchable skill checkboxes grouped by category, and custom skills with aliases. Saving **re-scores every saved job** from its stored description.

The default profile is 3 years plus Java, Core Java, Spring Boot, Hibernate, JPA, JavaScript, TypeScript, React, React Hooks, HTML5, CSS3, Tailwind, Supabase, PostgreSQL, SQL, Stripe/Payments, REST APIs, Git and OOP. Change it under **My profile**.

## How the score works

```
score = 85% × skill coverage + 15% × experience fit
```

- **Skill coverage:** each detected skill has a weight (required = 1, nice-to-have = 0.4) and earns credit: have = 1, partial = 0.5, missing = 0.
- **Experience gap:** if you have less than 60% of the minimum years asked (e.g. 8+ asked, you have 3), the score is capped at 49% ("Not yet") and the popup shows "Experience gap: needs 8+ yrs, you have 3".
- **Seniority mismatch:** titles with Staff / Principal / Lead / Architect / Senior Manager show a warning chip when you have under 6 years. This doesn't change the score.
- **Experience fit:** your years ÷ the minimum asked, capped at 1. "3-5 years" → 3. "4+ yrs", "minimum 3 years" and "5 or more years" are understood too. Text like "25 years in business" is ignored.

Skill detection (`src/engine/`):

| Rule | Example |
|---|---|
| 177-skill dictionary with aliases | `Spring Boot`, `springboot`, `Spring-Boot 3.x` |
| Tech-safe word boundaries | "Java" never matches "JavaScript"; "React" never matches "React Native"; SQL never matches inside "PostgreSQL" |
| Special names | `C++`, `C#`, `.NET`/`ASP.NET`, `Node.js`; "Go" only as Golang, "Go developer" or "Java, Go, Python" (never "go-to" or "go live") |
| Phrase rules | "scalable / distributed systems" → System Design; "secure APIs" → Auth; "state management" → Redux/Context/Zustand; "version control" → Git; "containerization" → Docker; "payment integration" → Payments |
| "Any one of" groups | "AWS/Azure/GCP", "Jenkins or GitHub Actions", "any cloud", "a framework such as React, Angular or Vue": having any one counts as a full match |
| Partial credit (50%) | Supabase → PostgreSQL, Spring Boot → Spring, Next.js → React, MySQL ↔ PostgreSQL, Jest ↔ Vitest |
| Required vs preferred | Headings like "Nice to have", "Preferred", "Good to have", "Bonus", and phrases like "…is a plus" mark skills as preferred |
| Unknown tech | Terms like "Apache Camel", "Keycloak", "Liquibase", "Log4j" that aren't in the dictionary are listed under **Other tech mentioned** |

## Job Safety Check

A separate panel in the popup flags **possible** red flags and ghost-job risk. It never changes the match %, and it can be turned off under **My profile → Job Safety Check**. It's rule-based and runs locally: no AI, no network.

- **Badge:** ✅ No red flags · ⚠️ N possible red flags (1–2) · 🚩 High risk (3+ flags, or any fee/deposit request)
- **Freshness line:** e.g. `🕒 Posted 1 month ago · Over 100 applicants · Reposted`, labelled **Fresh** (≤ 14 days), **Ageing** (15–45 days or 100+ applicants) or **Possible ghost job** (> 45 days, reposted, or talent-pool wording)

| Check | Examples |
|---|---|
| Scam language | registration / training / security fee or deposit, "pay to apply", "no interview", "100% job guarantee", "earn ₹3000 per day", "limited seats", MLM / "refer and earn" |
| Off-platform contact | WhatsApp / Telegram numbers or links, gmail / yahoo / outlook / hotmail / rediffmail addresses |
| Misleading salary | fresher or 0–1 yr roles above 15 LPA, ranges where max > 4× min, "unlimited earning", big round salary with almost no details (INR LPA / lakh / ₹ per month, USD) |
| Expired | "No longer accepting applications", "job has expired", "no longer available", a past JSON-LD `validThrough` |
| Low quality | under 400 characters, no skills detected, no company name, lots of CAPS or "!!!", heavy urgency wording |
| Ghost job / repost | posted > 45 days ago, "Reposted", talent-pool wording ("future opportunities", "always hiring"…) |

**Repost tracking:** each analysed job leaves a small "seen" record in `chrome.storage.local`. A record holds the URL / job id, the company, a normalised title, a fingerprint of the JD, the first-seen date and the posted age. Up to 2000 records are kept, and the oldest are removed first. If the same company, a similar title and a similar JD show up again under a different job id, or with a newer posted date, the panel says **"Possibly reposted — you first saw this on <date>"**.

Patterns and thresholds are in [`src/engine/safety.ts`](src/engine/safety.ts). The page selectors for posted age, applicants and expiry banners are `metaScope` / `pageInfo` in [`src/config/selectors.ts`](src/config/selectors.ts). The tracker table shows the safety badge, and the CSV has **Safety** and **Freshness** columns.

## Customising

- **Site selectors:** all DOM selectors are in [`src/config/selectors.ts`](src/config/selectors.ts). If LinkedIn or Naukri change their markup, update the lists there (first match wins). When no selector matches, the extractor falls back to methods that don't depend on class names:
  - the section under an "About the job" / "Job description" heading
  - `Title | Company | LinkedIn` from the tab title
  - a company link near the description
  - schema.org `JobPosting` data on other sites

  It clicks "See more" and retries for up to 3 s (`retryMs`) while the page renders. A text selection over 150 characters always takes priority, and nothing is clicked in that case.
- **Skills:** add or edit entries in [`src/engine/skills.ts`](src/engine/skills.ts) (id, name, category, alias regexes, related skills, learning tip). For one-off tools, use **Custom skills** in the profile page instead; no code needed.
- **Groups and phrases:** see [`src/engine/groups.ts`](src/engine/groups.ts) and [`src/engine/phrases.ts`](src/engine/phrases.ts).
- After changing matching logic, bump `ENGINE_VERSION` in [`src/engine/index.ts`](src/engine/index.ts). Saved jobs are then re-scored automatically the next time the popup or tracker opens.

## Development

```bash
npm test             # Vitest: engine, storage helpers, DOM extractor (happy-dom)
npm run test:watch
npm run typecheck
npm run build
npm run icons        # regenerate the PNG icons in public/icons
```

The tests include five realistic JDs: a Java backend role, a React frontend role, a full stack role, a Naukri key-skills list, and one with unusual wording. They also cover edge cases (Java vs JavaScript, React vs React Native, C/C++/C#/.NET, "Go", "any one of" groups, required vs preferred, experience parsing, scoring, CSV escaping and URL de-duplication).

### Project layout

```
manifest.config.ts       MV3 manifest (built by @crxjs/vite-plugin)
popup.html, tracker.html entry pages
src/config/selectors.ts  site selectors
src/extract/             function injected with chrome.scripting.executeScript
src/engine/              pure, rule-based matching engine + tests
src/storage/             chrome.storage wrappers, job upsert/re-score/CSV helpers
src/components/          shared UI (score ring, chips, status select)
src/popup/               popup UI
src/tracker/             tracker page (stats, table, learn-next, profile editor)
```

## Privacy

Nothing leaves your browser. The extension makes no network requests. It reads a page only when you click its icon (`activeTab`), and it stores everything in `chrome.storage.local`. Removing the extension deletes the data.
