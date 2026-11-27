# Solana School Website — Build Spec for Claude Code

> **How to use this file:** Put it in the repo root as `SPEC.md`, and put the design screenshots in `docs/design/` (see §11).
> Build in the order given in §14 (Build Phases). Finish each phase, including its acceptance checks, before starting the next.
> Where a library version matters, use the **latest stable** release and check its current docs before coding against it.

---

## 1. Project Overview

**Solana School** runs cohort-based, hands-on Solana developer classes (for example the *Fall Class 2026*: Aug 31 – Oct 16, 2026, Mon/Wed/Fri, 1.5h live sessions, 7 weeks, 21 sessions, ending with **Demo Day → Colosseum**). The classes are run by Solana Foundation DevRel hosts and Teaching Assistants (TAs).

The website is the single home for Solana School:

- **Public visitors** see the next class, past classes and their Demo Day winners, the syllabus, reviews, the team and alumni, and can apply.
- **Students** sign in, follow the schedule, join Google Meet sessions, check in for attendance, submit assignments as GitHub pull requests, track progress, book office hours and receive **NFT certificates and badges** in their Solana wallet.
- **Admins (mentors, hosts, TAs)** use a **hidden** admin area to manage *all* site content and run the class: approving applications, reviewing PRs, marking attendance, minting certificates, and so on. **No code changes are needed to update the site.**

### How each class runs (from the orientation deck — use it for copy and structure)
`Learn concept (live in class)` → `Solo challenge (between sessions)` → `Debug together (back in class)` → `Ideate (your project)` → `Demo Day (submit, then Colosseum)`

### House rules (seed into the FAQ and class page)
- Attendance is checked. It isn't the only completion criterion, but it may be referenced later.
- Demo Day attendance is **required** to complete the course.
- All communication happens on Discord.
- Class materials are shared after each session. Recordings are **not** provided.

---

## 2. Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | Full stack: server components, server actions and route handlers act as the backend. No separate backend service. |
| Styling/UI | **Tailwind CSS + shadcn/ui** | Customized heavily to the design system in §11. |
| Animation | Framer Motion (sparingly) + CSS keyframes for the marquee | |
| Database | **Postgres on Supabase** | Also provides Storage (images, slides) and row-level security (RLS) as a second line of defense. |
| ORM | **Drizzle ORM + drizzle-kit migrations** | |
| Auth | **Auth.js (NextAuth v5)** | Providers: GitHub, X/Twitter (OAuth 2.0), Google, plus a custom **Sign In With Solana (SIWS)** credentials provider. Account linking. |
| Wallet | `@solana/wallet-adapter-react` (+ `-react-ui`, `-wallets`), `@solana/kit` / `@solana/web3.js` | Phantom, Solflare, Backpack, and any Wallet Standard wallet. |
| NFTs | **Metaplex Core** via **Umi** (`@metaplex-foundation/mpl-core`, `umi-bundle-defaults`, `umi-uploader-irys`) | Non-transferable certificates via the `PermanentFreezeDelegate` plugin. Devnet first; network set by env. |
| GitHub | **GitHub App** + `@octokit/app` / `@octokit/webhooks` | PR webhooks and approve/label/merge from the admin panel. |
| Background jobs | **Inngest** (or Trigger.dev) | Minting, emails, Discord sync, webhook processing, with retries. |
| Email | **Resend** + React Email | |
| Rate limiting | **Upstash Redis** (`@upstash/ratelimit`) | Applications, check-ins, login attempts, reviews. |
| Scheduling | Vercel Cron | Reminders, countdown state, cleanup. |
| Office hours | **Cal.com** embed | One booking link per staff member, set by admins. |
| Discord | Discord bot (REST API) + "Connect Discord" OAuth (link only, not a login) | Role sync for accepted students; webhook announcements. |
| OG images | `next/og` (`ImageResponse`) | Automatic social share images. |
| Validation | Zod | Every form and server action. |
| Markdown | MDX / `react-markdown` + a markdown editor in the admin panel (e.g. `@uiw/react-md-editor` or Tiptap) | Updates, syllabus, assignment briefs, FAQ. |
| Hosting | **Vercel** + Supabase | |
| Testing | Vitest (unit), Playwright (end-to-end) | |
| Quality | ESLint, Prettier, `tsc --noEmit` in CI (GitHub Actions) | |

---

## 3. Roles & Permissions

| Role | Who | Can |
|---|---|---|
| `public` | Anyone | View public pages, join the waitlist, start an application (must sign in to submit). |
| `applicant` | Signed-in user with a pending application | See their application status. |
| `student` | Accepted into a cohort | Dashboard, schedule and Meet links for their cohort, check in, submit assignments, materials, office hours, leaderboard, link wallet, receive certificate and badges. |
| `alumni` | Graduated from any cohort | Everything students can do for past cohorts, plus edit an alumni profile and post a review. |
| `ta` | Teaching Assistant | Admin area (limited): review and approve PRs, assignments, attendance, session materials, applications (view and comment). **Cannot** edit site content, roles or theme, and cannot mint. |
| `mentor` | Host or mentor (full admin) | Everything: all content, cohorts, applications (decide), roles, minting, analytics, settings. |

- Roles are stored **per cohort** (`cohort_members.role`) plus a global `users.staff_role` (`null | 'ta' | 'mentor'`).
- Staff access needs **both** an allowlist entry (`staff_allowlist` by email or GitHub login) **and** `users.staff_role`.
- **Every** admin route, server action and API handler checks the role **on the server**. Hiding the admin login is not the security.

---

## 4. Authentication

### 4.1 Student / public sign-in — `/login`
Buttons: **Continue with GitHub**, **Continue with X**, **Continue with Google**, **Connect Solana wallet**.

- **One person = one `users` row with many linked `accounts`** (GitHub, X, Google, wallet, plus Discord as connect-only).
- `/settings/accounts` page: link or unlink each provider. Prevent unlinking the last sign-in method.
- Dashboard banner: show **"Connect GitHub"** (needed for assignments) and **"Connect wallet"** (needed for certificates) until both are linked.
- Auto-link by email **only** when the provider's email is verified (Google is). Otherwise link only while signed in.

### 4.2 Sign In With Solana (SIWS)
1. Client requests a nonce: `POST /api/auth/siws/nonce`. Store it in a short-lived (5 min) single-use record.
2. Wallet signs the message: domain, address, statement ("Sign in to Solana School"), nonce, issued-at, expiration, chain id.
3. The Auth.js credentials provider verifies the ed25519 signature (`@noble/curves/ed25519` or `tweetnacl`), the domain, the expiry and the nonce. Burn the nonce.
4. Create or link the wallet account (`provider = 'solana'`, `providerAccountId = <base58 pubkey>`).
5. The same flow is used to **link** a wallet to an existing signed-in account.

### 4.3 Hidden admin login — `/staff` (configurable, e.g. `STAFF_PATH=/staff`, or the subdomain `admin.<domain>`)
- **Not linked anywhere**: not in the nav, footer, `/login` or the sitemap. Mark it `noindex`, exclude it in `robots.txt`, and set the `X-Robots-Tag` header.
- Sign in with **Google or GitHub**, then require the account to be on `staff_allowlist`. If it isn't, show a generic "Not authorized" page that doesn't reveal that the area exists.
- **Second step required for staff**: passkey (WebAuthn) or TOTP authenticator, enrolled on first staff login.
- Rate-limit attempts. Log every staff login to `audit_log`.
- Staff sessions are shorter (for example 12h) than student sessions (30 days).

### 4.4 Middleware
- `/dashboard/**` and `/settings/**` require a signed-in user.
- `/staff/**` (except `/staff/login`) requires a staff role and a completed second step. Otherwise return a **404** so the area doesn't advertise itself.

---

## 5. Site Map & Pages

### 5.1 Global layout
- **Header nav** (from the mockups): logo "SOLANA SCHOOL" with a seasonal icon at left. Tabs: **one tab per featured cohort** (e.g. `WINTER CLASS`, `FALL CLASS`, managed by admins), then `REVIEWS`, `PEOPLE`. A green **"Join Discord"** pill button on the right. When signed in, the user's avatar menu (Dashboard, Accounts, Sign out).
- **Footer**: social icons for **X, LinkedIn, Discord, Instagram** (Simple Icons / `react-icons`), with URLs edited by admins (`social_links`). Also links to Syllabus, Schedule, Updates, FAQ and Apply. **No staff link.**
- Dark theme only. A dot-grid background across the whole site.

### 5.2 Public pages

| Route | Page | Content |
|---|---|---|
| `/` | **Home / Next class** | Hero for the *upcoming* cohort (see the Winter mockup): tilted yellow tag "SOLANA SCHOOL · WINTER CLASS", headline "THIS WINTER IS FOR **BUILDERS**", state line ("DETAILS COMING SOON" / "APPLICATIONS OPEN" / "IN SESSION"), subtext, CTAs (**Apply** / "Applications opening soon" when disabled, plus "Get updates on Discord"), seasonal sticker art and a green blob "SOLANA SCHOOL WINTER CLASS". **Countdown** to applications opening or the class start. **Waitlist email signup.** Marquee strip. Latest updates. "The class in numbers". Featured reviews. Team preview. Big solana.com-style CTA cards (Apply, Join Discord, Explore past classes). |
| `/class/[slug]` | **Cohort page** (e.g. `/class/fall-2026`) | For a past cohort, the **Showcase** layout (Fall mockup): tag "SOLANA SCHOOL · FALL CLASS · SHOWCASE", headline "FALL 2026 DEMO DAY **WINNERS**", dates and schedule line, marquee, **"THE CLASS IN NUMBERS"** stat cards (7 weeks, 21 sessions, 1.5h, 1 Demo Day), winners, then the full **Demo Day project gallery**. For an upcoming or current cohort: overview, how class works, syllabus summary, schedule, team, apply CTA. |
| `/syllabus` (+ `/class/[slug]/syllabus`) | **Syllabus** | Week-by-week modules for the current cohort (docs-style layout, §11.6). |
| `/schedule` | **Schedule** | Session list for the current cohort in the **viewer's local timezone**, with a "Next session" highlight. **Join Google Meet** button: visible and enabled only for accepted students and staff of that cohort, and only from 10 min before start until the end. Everyone else sees "Students only". `.ics` calendar feed (`/schedule.ics`, per-user tokenized feed for students so it can include Meet links). |
| `/updates`, `/updates/[slug]` | **Updates** | Announcements about the next class, published by admins. Automatic share image per post. |
| `/reviews` | **Reviews wall** | Reviews mockup: tag "SOLANA SCHOOL · REVIEWS", headline "BUILDERS SAY **THINGS**", subtext "Unfiltered words from people who came curious and left shipping.", **"Share your review →"** button (alumni only; otherwise prompt to sign in), marquee, **masonry wall** of quote cards (colored borders cycling green/orange/purple/yellow, big green quote mark, text, initials or avatar circle, name, cohort line). Only **approved** reviews are shown. Filter by cohort. |
| `/people` | **People** | **Meet the Team** (hosts/mentors and TAs, orientation-deck card style, §11.5), grouped "YOUR HOSTS" and "TEACHING ASSISTANTS", with a cohort switcher. **Alumni** directory: cards with "where are they now", links, cohort, and a winner badge if they won. **Past winners** section grouped by cohort. |
| `/people/[handle]` | Alumni profile | Bio, current role or project, links (GitHub, X, LinkedIn, site), cohorts, Demo Day project(s), badges. |
| `/faq` | **FAQ** | Accordion, admin-managed (time commitment, prerequisites, cost, timezones, recordings, house rules…). |
| `/apply` | **Apply** | Application form (§6.1). Requires sign-in, with GitHub linked. Disabled with a message when applications are closed. |
| `/login` | Student sign-in | §4.1 |

### 5.3 Student area (signed in)

| Route | Page |
|---|---|
| `/dashboard` | **Student dashboard**: next session card (countdown + **Join Meet** + **Check in**), assignments due (with PR status chips: Not submitted / Pending review / Changes requested / Approved), attendance % against the required threshold, **certificate progress checklist** (assignments approved, attendance, Demo Day attended, wallet linked), recent updates, badges earned, leaderboard rank, "Connect GitHub/wallet" prompts, application status (for applicants). |
| `/dashboard/assignments` & `/dashboard/assignments/[id]` | **Assignment pages**: brief (markdown), starter repo link / "Create my repo" (template repo), due date, how to submit (open a PR on the assignment repo), linked PR status and **TA feedback** thread. |
| `/dashboard/sessions` & `/dashboard/sessions/[id]` | **Session materials archive**: per session, the slides, code and links shared after class. Attendance status for each. |
| `/dashboard/office-hours` | **Office hours**: staff cards with an embedded Cal.com booking. |
| `/dashboard/leaderboard` | **Leaderboard** for the cohort (points, badges). Students can opt out of being listed by name. |
| `/dashboard/certificate` | Certificate status. Once minted: preview image, explorer link and **downloadable share image** to post on X/LinkedIn. **No public verification page** (see §15). |
| `/dashboard/profile` | Edit the alumni profile ("where are they now", links). |
| `/dashboard/review` | Write or edit their review (alumni only; goes to moderation). |
| `/dashboard/demo` | Submit or edit their Demo Day project (title, description, video URL, GitHub, devnet link, team members). |
| `/settings/accounts` | Link or unlink GitHub / X / Google / wallet / Discord. |

### 5.4 Admin area — `/staff/**` (hidden)
Left-sidebar layout (docs-style). Every content type has **list → create/edit → draft/preview/publish**. Saving calls `revalidatePath`/`revalidateTag` so public pages update **immediately, without a redeploy**.

| Section | Mentor | TA |
|---|---|---|
| Overview (today's sessions, pending PRs, pending applications, pending reviews) | ✓ | ✓ |
| **Cohorts**: create a cohort (name, season, slug, dates, days, session length, theme season/accent, status: upcoming / applications_open / in_session / completed, featured in nav, application open/close dates, certificate rules) | ✓ | view |
| **Sessions**: date/time (timezone-aware), title, Meet link, materials upload, Demo Day flag | ✓ | ✓ |
| **Applications**: review queue, comments, accept / waitlist / reject (sends email + Discord role on accept) | ✓ decide | comment |
| **Assignments**: create (brief, starter/template repo, assignment repo, due date, required?, points) | ✓ | ✓ |
| **Submissions / PR review queue**: PR title, author, diff link, CI status → **Approve** (approves the PR on GitHub + label `approved` + optional merge), **Request changes** (posts the review comment on GitHub), feedback shown to the student | ✓ | ✓ |
| **Attendance**: per-session roster, override check-ins, mark Demo Day attendance | ✓ | ✓ |
| **Certificates**: eligibility table → mark graduated → **Mint** (single or batch) → status/retry | ✓ | view |
| **Badges**: define badges (name, art, criteria, points, NFT yes/no) → award manually or by rule → mint | ✓ | award |
| **Content**: Updates, Syllabus, FAQ, Team members, Alumni/Winners, Demo Day showcase curation, Social links, Homepage (hero copy, countdown target, marquee phrases, stats), Theme/season | ✓ | ✗ |
| **Reviews moderation**: approve / reject / feature / edit typos | ✓ | ✗ |
| **Office hours**: staff Cal.com links | ✓ | own |
| **Waitlist**: export CSV, send announcement | ✓ | ✗ |
| **Analytics** (§6.12) | ✓ | view |
| **Staff & roles**: allowlist, assign ta/mentor | ✓ | ✗ |
| **Audit log** | ✓ | ✗ |

---

## 6. Feature Specs

### 6.1 Applications
- Fields: name, email (prefilled), GitHub (must be linked), X handle (optional, prefilled if linked), country/timezone, experience level, Solana/Rust experience, links (portfolio/projects), "Why do you want to join?", "What do you want to build?", commitment checkbox (attendance + Demo Day required), Discord username.
- One application per user per cohort. Editable until the deadline.
- Statuses: `draft → submitted → under_review → accepted | waitlisted | rejected`. Show the status on the dashboard ("Under review / Accepted / Waitlisted").
- On **accept**: create `cohort_members (role=student)`, send the acceptance email (Resend), queue Discord role sync, show a welcome checklist on the dashboard.
- Rate-limit submissions. Validate with Zod.

### 6.2 Waitlist & countdown
- Homepage email capture → `waitlist_emails (email, cohort_id?, source, confirmed)` with double opt-in email.
- The countdown target is set by admins per cohort (applications open date, otherwise class start date).
- Admins can export CSV and send "Applications are open" emails as an Inngest batch job.

### 6.3 Schedule & Google Meet
- `class_sessions` holds `starts_at` (UTC), `duration_min`, `meet_url`, `title`, `week`, `is_demo_day`.
- Show times in the viewer's timezone (`Intl.DateTimeFormat`), with the timezone label.
- The **Meet URL is never sent to the client** unless the viewer is an accepted student or staff of that cohort. Fetch it with a server action on click (`getJoinLink(sessionId)`), then redirect.
- The Join button is active from `starts_at - 10min` to `starts_at + duration`.
- Per-user `.ics` feed using a secret token.

### 6.4 Attendance
- **Check in** button on the dashboard and schedule, active only during the live window. One row per user per session (`attendance`, unique on `(session_id, user_id)`). Records `method: 'self' | 'ta'` and a timestamp.
- TAs can mark or override present/absent/excused.
- Demo Day attendance is a separate required flag (session `is_demo_day`).
- Attendance % feeds certificate eligibility (threshold set per cohort, e.g. 75%).

### 6.5 Assignments & GitHub PR approval
- **GitHub App** installed on the Solana School org (or the class org). Permissions: Pull requests (read/write), Contents (read; write only if merging), Metadata (read), Checks (read). Subscribe to `pull_request`, `pull_request_review`, `check_suite` events.
- Each assignment has `repo_full_name` (where PRs are opened) and an optional `template_repo` for starter code.
- Webhook `POST /api/webhooks/github`: verify the signature, store the raw event in `webhook_events` (skip duplicates by delivery id), hand off to an Inngest job.
- Match the PR to a submission: PR author's GitHub id → `accounts(provider='github')` → user. Assignment found by repo, plus the PR branch name / title convention or a label (e.g. `assignment:<slug>`). PRs that can't be matched go to an "Unmatched PRs" queue for manual assignment.
- Statuses: `pending_review → changes_requested → pending_review … → approved` (also `closed`).
- Admin actions use the GitHub App installation token: **Approve** = create a PR review `APPROVE` + label `approved` (+ optional merge). **Request changes** = review `REQUEST_CHANGES` with the comment. Mirror the feedback into `submission_feedback` so students see it on the site.
- Points are awarded on approval.

### 6.6 Certificates (NFT)
- **Eligibility** (per-cohort config): all *required* assignments approved, attendance ≥ threshold, Demo Day attended, wallet linked. Shown as a checklist to students and as a table to admins.
- A mentor marks the student **graduated** (`cohort_members.status = 'graduated'`, role becomes alumni) → **Mint** (single or batch).
- Inngest job `certificate.mint`:
  1. Generate the certificate image (server-side, `next/og` or `@vercel/og` → PNG) in the cohort's theme: name, cohort, dates, "Demo Day winner" flag if applicable.
  2. Upload the image + JSON metadata to Arweave via Irys (Umi uploader).
  3. Mint a **Metaplex Core asset** into a per-cohort **Core collection**, owner = student wallet. Add the `PermanentFreezeDelegate` plugin (frozen = true, authority = school) so it's **non-transferable**. Attributes: cohort, graduation date, winner (bool).
  4. Save `asset_address`, `tx_signature` and `status` (`queued | uploading | minting | minted | failed`) with error details, retrying with backoff.
- The school **authority keypair** lives only on the server (`SCHOOL_AUTHORITY_SECRET_KEY`, base58; ideally from a secrets manager). It never reaches the client.
- Network comes from `SOLANA_CLUSTER` (`devnet` first, `mainnet-beta` later) with `SOLANA_RPC_URL`.
- The student certificate page shows the preview, explorer link and a downloadable share image. **No public `/cert/[id]` verification page.**

### 6.7 Badges & leaderboard
- `badges` (slug, name, description, image, points, `is_nft`, rule json or manual). Examples: *First PDA*, *Shipped to Devnet*, *Perfect Attendance*, *Helpful Builder* (TA-awarded), *Demo Day Winner*.
- Awarded → `user_badges`. If `is_nft`, mint a small Core asset (same pipeline, its own collection, may be transferable or frozen; configurable).
- **Points** (`points_ledger`: user, cohort, amount, reason, ref): approved assignment, attendance check-in, badges. Leaderboard = sum per cohort. Students can opt out of public listing.

### 6.8 Demo Day showcase
- Students submit projects (`demo_projects`: cohort, title, tagline, description md, video URL (YouTube/Loom embed), GitHub, devnet/live link, image, team members (many-to-many with users)).
- Admins curate: publish, set placement (`winner_1`, `winner_2`, `winner_3`, `honorable_mention`), mark Colosseum submission.
- Shown on `/class/[slug]` (winners on top) and on alumni profiles.

### 6.9 Alumni & "where are they now"
- `alumni_profiles` (user, handle, headline, current role/company/project, bio, links, visibility).
- Shown on `/people` and `/people/[handle]`. Past winners highlighted and grouped by cohort.
- Admins can create alumni entries for **past cohorts that predate the site** (no user account required, with `user_id` nullable).

### 6.10 Reviews
- Only **alumni** (or staff/guest lecturers, entered by admins) can post. One review per user per cohort.
- Statuses: `pending → approved | rejected`, plus `featured` (shown on the homepage).
- The wall uses a CSS-columns masonry layout. Card border color rotates through the palette (or is chosen by the admin).

### 6.11 Office hours
- `staff_profiles.cal_link`. The office-hours page embeds Cal.com (`@calcom/embed-react`) per staff member. Students only.

### 6.12 Admin analytics
Per cohort: applications (total, by status, over time), acceptance rate, active students, attendance per session and average, assignment completion rate and median review time, certificates minted, waitlist size, reviews count. Use simple SQL aggregates, shown as charts (Recharts) and stat tiles in the site style.

### 6.13 Discord
- **Announcements**: publishing an Update optionally posts to the Discord channel webhook (`DISCORD_ANNOUNCE_WEBHOOK_URL`).
- **Role sync**: students link Discord via OAuth (`identify` scope; *connect only, not a login method*). On acceptance, an Inngest job uses the bot token to add the cohort role (`cohorts.discord_role_id`) in the guild (`DISCORD_GUILD_ID`). It removes or swaps the role to an alumni role after graduation. If Discord isn't linked yet, show a dashboard prompt and retry once it is.

### 6.14 Social share images
`next/og` routes: `/og/update/[slug]`, `/og/class/[slug]`, `/og/default`, plus the student-only certificate share image (generated in the dashboard and downloaded, not on a public page). Use the site style: dark background, condensed cream/green headline, yellow tag, seasonal stickers.

### 6.15 Admin content editing (no code changes)
Everything visible on public pages comes from the database and can be edited in `/staff`: hero copy, tag line, countdown, marquee phrases, stats, CTA texts, updates, syllabus, FAQ, team members (photo upload, ring color, role line, bio, order, group, cohort), alumni and winners, showcase, reviews, social links, featured nav cohorts, season theme. Workflow: **draft → preview → publish** (and **schedule** for updates). Image uploads go to Supabase Storage (`public` bucket for site images, private bucket for materials, served via signed URLs to students). Every change is written to `audit_log`.

---

## 7. Data Model (Drizzle / Postgres)

> All tables have `id uuid pk default gen_random_uuid()`, `created_at`, `updated_at`, unless noted. Use Postgres enums where shown.

**Identity**
- `users`: name, email (unique, nullable), image, `staff_role` enum(`ta`,`mentor`) null, `staff_2fa_enabled` bool, `leaderboard_opt_out` bool
- `accounts`: user_id fk, provider (`github`|`twitter`|`google`|`solana`|`discord`), provider_account_id, username/handle, tokens (encrypted; only where needed), unique(provider, provider_account_id)
- `auth_sessions`, `verification_tokens` (Auth.js adapter tables)
- `siws_nonces`: nonce, expires_at, used_at
- `staff_allowlist`: email or github_login, intended_role, added_by
- `staff_profiles`: user_id, cal_link, display order
- `webauthn_credentials` / `totp_secrets` (encrypted) for staff 2FA

**Cohorts**
- `cohorts`: slug, name ("Fall Class 2026"), season enum(`fall`,`winter`,`spring`,`summer`), year, start_date, end_date, days ("Mon/Wed/Fri"), session_minutes, status enum(`upcoming`,`applications_open`,`in_session`,`completed`), applications_open_at, applications_close_at, featured_in_nav bool, nav_label, theme jsonb (accent, sticker set), stats jsonb, hero jsonb (tag, headline, highlight word, subtext, state line, CTAs), marquee_phrases text[], discord_role_id, attendance_threshold int, certificate_collection_address, badge_collection_address
- `cohort_members`: cohort_id, user_id, role enum(`student`,`ta`,`mentor`,`host`), status enum(`active`,`graduated`,`dropped`), graduated_at, unique(cohort_id,user_id)

**Admissions**
- `applications`: cohort_id, user_id, answers jsonb, status enum(`draft`,`submitted`,`under_review`,`accepted`,`waitlisted`,`rejected`), decided_by, decided_at, unique(cohort_id,user_id)
- `application_comments`: application_id, author_id, body
- `waitlist_emails`: email, cohort_id null, source, confirmed_at, unsubscribed_at

**Classes**
- `class_sessions`: cohort_id, week, title, starts_at timestamptz, duration_min, meet_url (never public), is_demo_day, summary
- `session_materials`: session_id, kind enum(`slides`,`code`,`link`,`file`), title, url/storage_path, published
- `attendance`: session_id, user_id, status enum(`present`,`absent`,`excused`), method enum(`self`,`ta`), marked_by, checked_in_at, unique(session_id,user_id)

**Coursework**
- `syllabus_items`: cohort_id, order, week, title, summary md, topics text[], published
- `assignments`: cohort_id, slug, title, brief md, repo_full_name, template_repo, due_at, required bool, points, published
- `submissions`: assignment_id, user_id, pr_number, pr_url, pr_title, head_sha, status enum(`pending_review`,`changes_requested`,`approved`,`closed`), reviewed_by, reviewed_at, unique(assignment_id,user_id)
- `submission_feedback`: submission_id, author_id, body, github_review_id
- `unmatched_prs`: payload summary, resolved

**Rewards**
- `certificates`: cohort_id, user_id, wallet, status enum(`queued`,`uploading`,`minting`,`minted`,`failed`), metadata_uri, image_uri, asset_address, tx_signature, error, attempts, unique(cohort_id,user_id)
- `badges`: slug, name, description, image_url, points, is_nft, rule jsonb null
- `user_badges`: badge_id, user_id, cohort_id, awarded_by, asset_address null, mint_status
- `points_ledger`: user_id, cohort_id, amount, reason, ref_type, ref_id

**Content**
- `posts` (updates): slug, title, excerpt, body md, cover_image, status enum(`draft`,`scheduled`,`published`), publish_at, author_id, post_to_discord bool
- `faqs`: question, answer md, order, published
- `team_members`: cohort_id null (null = evergreen), user_id null, name, role_line ("MAIN HOST · HEAD OF DEVREL"), group enum(`host`,`ta`,`mentor`,`guest`), bio, photo_url, ring_color, order, links jsonb, published
- `social_links`: platform enum(`x`,`linkedin`,`discord`,`instagram`), url, order, visible
- `site_settings`: key/value jsonb (homepage blocks, current/next cohort pointers, default theme)

**Community**
- `demo_projects`: cohort_id, title, tagline, description md, video_url, github_url, live_url, image_url, placement enum(`winner_1`,`winner_2`,`winner_3`,`honorable_mention`,`none`), colosseum bool, status (`draft`,`submitted`,`published`)
- `demo_project_members`: project_id, user_id null, display_name
- `alumni_profiles`: user_id null, handle unique, name, headline, current_role, current_company_or_project, bio, links jsonb, photo_url, visible
- `reviews`: user_id null, cohort_id, author_name, author_subtitle ("Fall 2026" / "Summer School alum"), body, status enum(`pending`,`approved`,`rejected`), featured bool, border_color null

**Ops**
- `audit_log`: actor_id, action, entity_type, entity_id, diff jsonb, ip, created_at
- `webhook_events`: source, delivery_id unique, event_type, payload jsonb, processed_at, error

Enable **Supabase RLS** on all tables as a second layer, while the app enforces authorization in the server layer (all database access goes through server code using the service role, scoped by the session user). Students must never be able to read another student's Meet link context, application, attendance or feedback.

---

## 8. Backend Architecture

```
app/
  (public)/            page.tsx, class/[slug], syllabus, schedule, updates, reviews, people, faq, apply, login
  (student)/dashboard/ ... , settings/accounts
  staff/               login, (admin)/... — hidden; middleware → 404 for non-staff
  api/
    auth/[...nextauth]/route.ts
    auth/siws/nonce/route.ts
    webhooks/github/route.ts
    webhooks/discord/route.ts (if needed)
    inngest/route.ts
    schedule.ics/route.ts
  og/...               share image routes
lib/
  auth/ (config, providers, siws, roles, require-role.ts)
  db/ (schema/*.ts, client.ts, queries/*)
  github/ (app.ts, match-pr.ts, review.ts)
  solana/ (umi.ts, mint-certificate.ts, mint-badge.ts, siws-verify.ts)
  discord/ (bot.ts, roles.ts, announce.ts)
  email/ (templates/*, send.ts)
  ratelimit.ts, audit.ts, revalidate.ts, storage.ts
inngest/ functions: github.pr, certificate.mint, badge.mint, discord.syncRole, email.send, waitlist.broadcast, reminders.session
components/ ui (shadcn) + brand (§11.7)
drizzle/ migrations
scripts/ seed.ts, create-core-collection.ts
```

- **Server actions** for all mutations, each one: `requireRole()` → Zod parse → database transaction → `audit()` → `revalidate*()`.
- **Route handlers** only for external callers (webhooks, Inngest, ICS, OG, SIWS nonce).
- **Idempotency**: webhooks deduplicated by `delivery_id`. Mint jobs keyed by `(cohort,user)` so they can't double-mint.

---

## 9. Environment Variables

```
# App
NEXT_PUBLIC_SITE_URL=
STAFF_PATH=/staff
AUTH_SECRET=
# Database / Supabase
DATABASE_URL=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
# OAuth
AUTH_GITHUB_ID=            AUTH_GITHUB_SECRET=
AUTH_TWITTER_ID=           AUTH_TWITTER_SECRET=
AUTH_GOOGLE_ID=            AUTH_GOOGLE_SECRET=
DISCORD_CLIENT_ID=         DISCORD_CLIENT_SECRET=
# GitHub App
GITHUB_APP_ID=  GITHUB_APP_PRIVATE_KEY=  GITHUB_APP_WEBHOOK_SECRET=  GITHUB_APP_INSTALLATION_ID=
# Solana
SOLANA_CLUSTER=devnet
SOLANA_RPC_URL=
NEXT_PUBLIC_SOLANA_CLUSTER=devnet
SCHOOL_AUTHORITY_SECRET_KEY=   # server only, base58
IRYS_NETWORK=devnet
# Discord
DISCORD_BOT_TOKEN=  DISCORD_GUILD_ID=  DISCORD_ANNOUNCE_WEBHOOK_URL=  NEXT_PUBLIC_DISCORD_INVITE_URL=
# Email / jobs / rate limit
RESEND_API_KEY=  EMAIL_FROM=
INNGEST_EVENT_KEY=  INNGEST_SIGNING_KEY=
UPSTASH_REDIS_REST_URL=  UPSTASH_REDIS_REST_TOKEN=
# Encryption for stored tokens / TOTP secrets
ENCRYPTION_KEY=
```
Provide `.env.example` with all of these. Never prefix a secret with `NEXT_PUBLIC_`.

---

## 10. Security Checklist
- Server-side role checks on every staff page, action and API route. Non-staff get a 404 on `/staff/**`.
- Staff 2FA (passkey/TOTP). Shorter staff sessions. Rate-limited logins. Everything audited.
- Meet links are only ever revealed server-side to authorized cohort members.
- SIWS: single-use nonces, domain and expiry checks.
- Webhook signature verification (GitHub, Discord). Duplicate events ignored.
- The minting keypair lives only on the server. Mint jobs are idempotent. Devnet until explicitly switched.
- Zod validation everywhere. Sanitize rendered markdown (`rehype-sanitize`). Secure upload MIME/size limits.
- Rate limits: application submit, check-in, review submit, waitlist signup, SIWS nonce.
- CSP and security headers. `robots.txt` disallows `/staff` and `/dashboard`.
- Encrypt stored OAuth tokens and TOTP secrets (`ENCRYPTION_KEY`).

---

## 11. Design System & UI

Reference screenshots (put them in `docs/design/`): Winter Class home hero, Fall 2026 showcase, Reviews wall (two views), Team cards (orientation deck), the orientation deck PDF, solana.com Community page, Solana Developers "Start here" docs page. **Match the mockups closely.**

### 11.1 Feel
Bold, playful, poster-like: a "learning in public / builders" zine look on a dark background. Big condensed type, sticker art, brush strokes, hard shadows. Logged-in areas use a calmer **docs-style** version of the same system.

### 11.2 Colors (approximate; check against the screenshots)
| Token | Hex | Use |
|---|---|---|
| `bg` | `#1c1c1c` | page background |
| `bg-raised` | `#242424` | cards |
| `border-subtle` | `#2e2e2e` | dividers, nav border |
| `cream` | `#f3efe6` | headlines, primary text |
| `muted` | `#b9b4aa` | body/secondary text |
| `green` | `#2ed38c` | brand accent, highlight words, primary buttons, brush strokes |
| `green-dark` | `#1f8f5f` | brush-stroke shadow/outline |
| `yellow` | `#f4c430` | tilted tag labels, stat borders, "details coming soon" |
| `orange` | `#e07a3a` | fall leaves, card borders |
| `purple` | `#9b6bff` | card borders, avatar rings, docs-style accents |
| `ice` | `#9cc8ff` | winter snowflake accents |
| Solana gradient | `#9945FF → #14F195` | used sparingly (hero spheres, special CTAs) |

Background: `bg` with a faint **dot grid** (`radial-gradient` ~1px dots, 24px spacing, ~6% opacity).

### 11.3 Typography
- **Display**: *Anton* (or *Bebas Neue*): uppercase, tight leading (~0.9), huge sizes (`clamp(3.5rem, 9vw, 8rem)`). Headline pattern: cream words + **one green highlight word** ("THIS WINTER IS FOR **BUILDERS**", "FALL 2026 DEMO DAY **WINNERS**", "BUILDERS SAY **THINGS**").
- **Body**: *Archivo* or *Inter*, 16–20px, `muted`.
- **Mono / labels**: *JetBrains Mono* or *IBM Plex Mono*, uppercase, letter-spacing 0.15–0.25em, 11–13px (nav items, role lines, tag labels, small meta).
- Load with `next/font`.

### 11.4 Signature elements
- **TagLabel**: yellow rectangle, black mono uppercase text, rotated −2° to −3°, hard black shadow. E.g. `SOLANA SCHOOL · FALL CLASS · SHOWCASE`.
- **BrushHeading**: section title in white/cream Anton on a **green brush-stroke blob** (SVG) with a thin dark-green offset outline. E.g. "THE CLASS IN NUMBERS", "YOUR HOSTS", "TEACHING ASSISTANTS".
- **Marquee**: full-width strip with top and bottom borders, infinitely scrolling condensed uppercase phrases in rotating colors (purple, green, yellow, orange) separated by ✦ sparkles: "DEBUG TOGETHER ✦ SHIP FOR DEMO DAY ✦ FROM FIRST PDA ✦ TO COLOSSEUM ✦ COME CURIOUS ✦ LEAVE SHIPPING". Phrases editable by admins. Respect `prefers-reduced-motion`.
- **StatCard**: dark card with a 2px colored border (white, green, yellow, purple in sequence), rounded ~16px, huge Anton number in the border color (7 / 21 / 1.5h / 1) + small label ("Weeks of hands-on building", "Live sessions, Mon/Wed/Fri", "Per session, built live in class", "Demo Day to ship for").
- **Seasonal stickers**: SVG/PNG stickers with a white outline and drop shadow, scattered and slightly rotated, with a gentle float animation. **Fall** = orange maple leaves. **Winter** = blue/white snowflakes. Plus shared stickers: purple "M"-shaped squiggle, green blob with the class name ("SOLANA SCHOOL WINTER CLASS"), yellow-green "@" ball, a small "Volume" slider widget card, faint mono JSON snippet text (`"name": "cou…"`, `"version": "1"`, `"spec": "0.1"`). The set is chosen by `cohort.theme.season`.
- **Buttons**: pill-shaped. Primary = green fill + dark text + hard offset shadow (`4px 4px 0 #000`). Secondary = transparent with a 2px cream border. Disabled-state copy like "Applications opening soon".
- **Nav**: mono uppercase links. The active item is a **green filled pill** with dark text. "Join Discord" is a green pill button with a hard shadow.

### 11.5 Team card (orientation-deck style)
Dark `bg-raised` card, 1.5px light border (the first card can use a green border), rounded ~12px, hard shadow, **staggered horizontal offset** (alternate cards indented) with a slight overlap. Left: **round photo (~88px) with a 3px colored ring** (purple / green / gold). Right: **name** in Anton uppercase cream (~28px), **role line** in green mono spaced caps ("MAIN HOST · HEAD OF DEVREL", "TEACHING ASSISTANT"), **one-line bio** in body text. Grouped under BrushHeadings "YOUR HOSTS" and "TEACHING ASSISTANTS". Small header crumb: `≡ SOLANA SCHOOL · FALL 2026 · ORIENTATION`-style mono line.

### 11.6 Docs-style layout (dashboard, syllabus, materials, assignments, staff)
Inspired by the Solana Developers "Start here" page: left sidebar (weeks/modules or admin sections) with an active item on a purple-tinted background. A **numbered quickstart-style progress list** (e.g. the certificate checklist, the week's steps). Main column with an H1 + intro paragraph. **Task cards** in a 2-column grid: icon tile, title, 1–2 line description, meta "First result ~10 min" → shown as "Est. ~45 min" / "Due Fri", and a link "Open assignment →". A purple-bordered callout box for important notices (e.g. "Next session starts in 2h — Join"). Same colors and fonts, but fewer stickers and no marquee.

### 11.7 solana.com-inspired accents (homepage only)
- Large **solid neon CTA cards** (green `#14F195`-ish, purple `#9945FF`-ish) with big dark headline text and a **black pill button** ("APPLY NOW", "JOIN DISCORD", "EXPLORE PAST CLASSES"), with a darker angled "shelf" shadow under the card.
- Optional glossy **gradient spheres** behind one hero/CTA section. Use sparingly so they don't clash with the sticker look.

### 11.8 Review card
Rounded ~20px, 2px border in a rotating palette color, `bg-raised`, big green **"❝"** mark top-left, quote text in cream body text, footer with an **initials or avatar circle** (colored ring, Anton initials) + name (bold) + cohort line in mono ("Fall 2026", "Summer School alum"). Masonry with CSS columns (3 / 2 / 1 by breakpoint).

### 11.9 Components to build (`components/brand/`)
`SiteHeader`, `SiteFooter` (social icons), `TagLabel`, `BrushHeading`, `DisplayHeadline` (with a highlight word prop), `Marquee`, `StatCard`, `SeasonStickers`, `PillButton`, `TeamCard`, `ReviewCard`, `ReviewWall`, `CountdownTimer`, `WaitlistForm`, `SessionCard` (Join + Check in), `ProjectCard`, `AlumniCard`, `NeonCTA`, `DocsSidebar`, `TaskCard`, `ProgressSteps`, `StatusChip`, `EmptyState`.

### 11.10 Responsive & accessibility
Mobile first. The nav collapses into a sheet menu. Stickers shrink or hide on small screens. Staggered cards stack. WCAG AA contrast (check green/yellow text on dark), visible focus rings, `alt` text for photos, reduced-motion support, keyboard-navigable admin.

---

## 12. Seed Data (`scripts/seed.ts`)
- **Cohort** `fall-2026`: "Fall Class 2026", season fall, Aug 31 – Oct 16 2026, Mon/Wed/Fri, 90 min, status `completed`, stats {7 weeks, 21 live sessions, 1.5h per session, 1 Demo Day}.
- **Cohort** `winter-2027` (placeholder): "Winter Class", season winter, status `upcoming`, hero state "DETAILS COMING SOON", subtext "Dates, tracks and applications will be announced right here and on Discord.", CTAs "Applications opening soon" (disabled) + "Get updates on Discord".
- **Fall 2026 syllabus** (8 items):
  1. Solana architecture, PDAs & your dev environment
  2. Anchor: build a vault & escrow from scratch
  3. Token-2022 & transfer hooks
  4. Native Rust with Pinocchio & CU optimization
  5. Metaplex, Codama & client generation
  6. Indexing with Geyser & real-time streams
  7. Office hours with Solana Foundation DevRel
  8. Demo Day: practice presenting, get ready for Colosseum
- **Team (Fall 2026)**:
  - Andre Correia: `MAIN HOST · HEAD OF DEVREL`. "Head of Developer Relations at Solana Foundation. Brings the guest lecturers and the hard questions." (purple ring)
  - Chaerin Kim: `MAIN HOST · DEVELOPER RELATIONS`. "Developer Relations at Solana Foundation. With you at every session, from your first PDA to Demo Day." (green ring)
  - Aryan Singh: `TEACHING ASSISTANT`. "Solana Summer School alum & developer, currently a 3rd-year undergraduate. Was in your seat last cohort." (gold ring)
  - Javier Bonilla: `TEACHING ASSISTANT`. "Solana Summer School graduate, University of Michigan class of 2026. Solo developer building in crypto since December 2025." (gold ring)
  - Use placeholder avatars; admins upload real photos.
- **FAQ**: house rules (§1) + placeholders.
- **Marquee phrases**: DEBUG TOGETHER, SHIP FOR DEMO DAY, FROM FIRST PDA, TO COLOSSEUM, COME CURIOUS, LEAVE SHIPPING.
- **Social links**: X, LinkedIn, Discord, Instagram (placeholder URLs; Discord from `NEXT_PUBLIC_DISCORD_INVITE_URL`).
- **Sample reviews** marked as samples (`status=pending`) so the live wall starts empty until real ones are approved.
- **Badges**: First PDA, Shipped to Devnet, Perfect Attendance, Helpful Builder, Demo Day Winner.
- `scripts/create-core-collection.ts`: creates the per-cohort Core collections on devnet and prints the addresses.

---

## 13. Emails (React Email + Resend)
Waitlist confirmation · Applications open · Application received · Accepted (with onboarding checklist: join Discord, link GitHub + wallet, set your Discord server name to something recognizable) · Waitlisted · Rejected (kind) · Session reminder (1h before, optional) · Changes requested on assignment · Assignment approved · Certificate minted.

---

## 14. Build Phases (with acceptance checks)

1. **Scaffold**: Next.js + TS + Tailwind + shadcn, fonts, design tokens, Drizzle + Supabase connection, lint/format/typecheck, CI, `.env.example`.
   ✅ App runs. `tsc` and lint pass. The tokens render on a `/_styleguide` page (dev only).
2. **Brand components & public shell**: all of §11.9, header/footer with social icons, dot grid, seasonal theming.
   ✅ The styleguide shows every component. Header and footer match the mockups. Fall/winter sticker sets switch by cohort.
3. **Schema, migrations & seed**: §7, §12.
   ✅ `pnpm db:migrate && pnpm db:seed` works on a fresh database.
4. **Public pages from the database**: Home (upcoming cohort hero, countdown, waitlist), `/class/[slug]` showcase, syllabus, updates, reviews wall, people (team + alumni + winners), FAQ.
   ✅ Pages match the screenshots. Content comes from the database. Lighthouse ≥ 90 for performance and accessibility.
5. **Auth**: GitHub, X, Google, SIWS, account linking, `/settings/accounts`, middleware, roles.
   ✅ One user can link all four. Wallet signature verified server-side. Unlinking the last method is blocked.
6. **Hidden staff area + admin content editing**: `/staff` login (allowlist + 2FA), admin layout, editors for every content type with draft/preview/publish, uploads, revalidation, audit log, mentor-vs-TA permissions.
   ✅ Non-staff get a 404. Editing any public content appears live without a redeploy. A TA can't access content/roles/minting.
7. **Admissions**: apply form, statuses, review queue, accept/waitlist/reject, emails, waitlist and broadcast.
   ✅ Full applicant journey works end to end.
8. **Schedule, Meet & attendance**: sessions, timezone display, gated Join, check-in window, TA overrides, ICS feed.
   ✅ The Meet URL never appears in the HTML or network responses for unauthorized users.
9. **Assignments & GitHub App**: assignment pages, webhook ingestion, PR matching, review queue, approve/request changes on GitHub, feedback mirrored, points.
   ✅ Opening a PR creates a submission. Approve in the admin approves on GitHub and updates the student dashboard.
10. **Student dashboard, materials, office hours, leaderboard, Demo Day submissions, alumni profile, reviews submission.**
    ✅ Dashboard shows accurate progress and the certificate checklist.
11. **Certificates & badges (devnet)**: eligibility, graduation, Inngest mint pipeline, Core collection, frozen non-transferable assets, retries, badge NFTs.
    ✅ A graduated test student receives a frozen Core asset on devnet. Re-running the job doesn't double-mint.
12. **Discord**: connect Discord, role sync, announcements webhook.
13. **Analytics, share images, polish**: admin analytics, OG images, empty states, loading states, error boundaries, 404/500 pages in brand style, responsive pass, accessibility pass.
14. **Testing & launch**: Vitest for auth/roles/eligibility/PR matching/SIWS; Playwright for apply → accept → check-in → submit PR (mocked) → approve → graduate → mint (mocked); security checklist §10; deploy to Vercel; switch to mainnet only when explicitly asked.

---

## 15. Out of Scope / Decisions
- ❌ **No public certificate verification page** (`/cert/[id]` or similar). Certificates are visible only to the owner in the dashboard (plus the downloadable share image and the explorer link).
- No light mode for now.
- No session recordings (matches house rules).
- No payments.
- Discord is **connect-only**, not a sign-in method. Sign-in methods are GitHub, X, Google and Solana wallet. The admin entry is separate and hidden.

---

## 16. Definition of Done
- Every feature in §5–§6 implemented and reachable. Mentor and TA permissions enforced server-side.
- All public content editable from `/staff` and live without a redeploy.
- UI matches the reference screenshots and the design system in §11 on desktop and mobile.
- Typecheck, lint, unit and end-to-end tests pass in CI. The security checklist is verified.
- README with setup (env, Supabase, GitHub App creation, OAuth apps, Discord bot, Core collection script, Inngest dev server) and deployment steps.
