# Solana School

The website for Solana School's cohort-based developer classes. `SPEC.md` is the build spec, and
the design references are in `docs/deisgn/`.

## Status (SPEC §14)

| Phase                                     | State                                                                                                                                                                              |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1–3. Scaffold, brand components, database | Done.                                                                                                                                                                              |
| 4. Public pages                           | Done: home, class pages, syllabus, updates, reviews, people, FAQ and waitlist signup.                                                                                              |
| 5. Sign-in                                | Built: GitHub, X, Google, Solana wallet, account linking and route protection. The OAuth providers need keys and haven't been tried against the real services.                     |
| 6. Staff area                             | Built: hidden sign-in with authenticator, content editors, drafts, uploads, waitlist export, staff roles and audit log. Not yet tried in a browser with a real staff account.      |
| 7. Admissions                             | Built: apply form, review queue, decisions, emails, double opt-in waitlist and announcements. Tested automatically; real Resend and Inngest accounts haven't been tried.           |
| 8. Schedule and attendance                | Built: sessions, local times, gated Join Meet, check-in, TA marks and calendar feeds. Tested automatically.                                                                        |
| 9. Assignments                            | Built: assignment pages, GitHub webhooks, matching, review queue, approve and request changes, feedback and points. Tested against a fake GitHub; not yet with a real GitHub App.  |
| 10. Student area                          | Built: dashboard with progress and certificate checklist, materials, office hours, leaderboard, Demo Day projects, alumni profiles, reviews, and graduation. Tested automatically. |
| 11. Certificates and badges               | Skipped for now: no certificate minting, certificate page or badge awarding.                                                                                                       |
| 12. Discord                               | Skipped for now: no account connection, role sync or announcement posting.                                                                                                         |
| 13–14                                     | Not started.                                                                                                                                                                       |

## Sign-in

Add these to `.env.local`, then restart `pnpm dev`.

1. `AUTH_SECRET` (required, at least 32 characters). Generate one with
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
   Wallet sign-in works with only this. Use a different secret in production.
2. `NEXT_PUBLIC_SITE_URL` must match the address in your browser (default
   `http://localhost:3000`). Wallet sign-in rejects any other domain.
3. For each OAuth provider, create an app and set both keys. The button turns on once both exist.

| Provider                                                 | Keys                                     | Local callback URL                                |
| -------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------- |
| GitHub (an **OAuth App**, not the GitHub App of phase 9) | `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`   | `http://localhost:3000/api/auth/callback/github`  |
| Google                                                   | `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`   | `http://localhost:3000/api/auth/callback/google`  |
| X (OAuth 2.0)                                            | `AUTH_TWITTER_ID`, `AUTH_TWITTER_SECRET` | `http://localhost:3000/api/auth/callback/twitter` |

Self-hosting outside Vercel in production also needs `AUTH_TRUST_HOST=true`.

How it works:

- Sessions are signed cookies (Auth.js requires this for wallet sign-in), so `auth_sessions` is
  unused. Roles and account existence are re-read from the database on every request.
- Only Google's verified email is stored and auto-linked. Other providers link while signed in.
- Every protected page and action must call `requireViewer` or `requireRole`; `proxy.ts` is only
  an early redirect. Staff pages use `requireStaff` (below).
- Wallets are detected through Wallet Standard. The picker is our own, not
  `wallet-adapter-react-ui`.

## Staff area

At `/staff/login` (change the first part with `STAFF_PATH`). Nothing on the site links to it.

### First-time setup

1. `pnpm db:migrate` (adds the tables and columns this area needs).
2. Set `ENCRYPTION_KEY` in `.env.local` to a new random value of at least 32 characters
   (generate it like `AUTH_SECRET`, but don't reuse that one). It encrypts authenticator
   secrets: **if it changes, every staff member must set up their authenticator again.**
3. Sign in to the site with GitHub or Google at least once.
4. Make yourself the first mentor: `pnpm staff add github <your-github-username> mentor`
   (or `pnpm staff add email <your-google-address> mentor`).
5. Open `/staff/login`, scan the QR code with an authenticator app and enter the code.

A staff session lasts 12 hours. Lost your phone? Another mentor can reset it under
**Staff & roles**, or run `pnpm staff reset-2fa github <username>`.

### Image uploads (optional)

In Supabase, create a Storage bucket named `public` and mark it **public**. Set `SUPABASE_URL`
and `SUPABASE_SERVICE_ROLE_KEY` (server only: this key bypasses all database security).
Without these, image fields still accept a public Supabase Storage address.

### Editing

- Saving updates the public site immediately; publish settings still apply. A tab a visitor
  already has open can show older content for up to 5 minutes when they follow site links.
- **Classes** and **Homepage & copy** also offer _Save draft_ → _Preview_ → _Publish_.
  Other content uses its publish setting as the draft state.
- Times in the staff area are in UTC.
- Edits made directly in Supabase appear after about a minute.

### How it's protected

- Access needs an allowlist entry **and** a role, a session started with GitHub or Google, and
  an authenticator code. All are re-checked on the server for every request.
- Every admin page, action and route calls `requireStaff` itself; a test enforces this.
  `proxy.ts` only adds the early 404.
- Someone whose access was removed during a live session gets the not-found page with status
  200, not 404, because the early check doesn't query the database. They get no content.
- Staff & roles, content, the waitlist and emails are mentor-only. TAs see the overview,
  applications, sessions, attendance, assignments, pull requests, student progress and their own
  office-hours link.
- Changes, uploads, exports and staff sign-ins are recorded in the audit log.

## Admissions and email

Run `pnpm db:migrate` once to add what this needs.

### Opening applications

In the staff area, edit a class under **Classes**: set its status to **applications open**,
optionally with open and close times (UTC), and publish. `/apply` takes applications for that
class (the homepage's class first, if several are open). Applicants must sign in and have
GitHub linked.

### Reviewing

**Applications** lists everything submitted; drafts stay private. TAs can read and comment.
Only mentors can mark as under review, accept, waitlist or reject. A decision emails the
applicant straight away, and accepting adds them to the class as a student. Changing an
acceptance marks their place as dropped.

### Announcing

**Waitlist** → **Send announcement** emails confirmed, subscribed addresses that signed up for
that class or for no particular class. Nobody gets the same class announcement twice.
Signups made before this phase are unconfirmed: those people need to sign up again.

### Email delivery

Every email is saved to `email_outbox` before it's sent. **Emails** in the staff area shows
what happened and can resend what's waiting or failed.

| Setup                             | What happens                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------- |
| No `RESEND_API_KEY`, `pnpm dev`   | Nothing is sent. Each email, links included, is printed in the terminal.        |
| No `RESEND_API_KEY`, production   | Emails are marked failed.                                                       |
| `RESEND_API_KEY` and `EMAIL_FROM` | Sent through Resend. Sending to other people needs a domain verified in Resend. |

**Inngest** (background jobs with automatic retries) is recommended in production: set
`INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY`, and register
`https://<your-domain>/api/inngest` in Inngest. Without it, emails are sent right after each
request, 40 at a time, and failures are retried from the **Emails** page. To try Inngest
locally, set `INNGEST_DEV=1` and run `npx inngest-cli@latest dev -u
http://localhost:3000/api/inngest`.

`NEXT_PUBLIC_SITE_URL` is used to build the links in emails. Changing `AUTH_SECRET` breaks
links already sent.

## Schedule and attendance

Run `pnpm db:migrate` once to add what this needs.

**Staff → Sessions & attendance** (TAs and mentors) creates sessions: class, week, title, time
and the timezone that time is in, length, Google Meet link and the Demo Day flag. Visitors see
times in their own timezone.

- **Join Google Meet** works for people with a place in the class (accepted students, and its
  TAs and hosts) and for staff signed in to the staff area, from 10 minutes before the start
  until the end. Everyone else sees "Students only". The link is looked up on the server when
  the button is pressed.
- **Check in** is for the class's current students, during the same window. It never replaces
  a mark a TA has made.
- **Attendance** lets staff mark present, absent or excused. A session with recorded
  attendance can't be deleted or moved to another class.
- **Percentage:** sessions attended out of finished sessions, leaving out excused ones, rounded
  down. A finished session with no mark counts as missed.

**Calendars:** `/schedule.ics?cohort=<slug>` is public and has no Meet links. Students also get
a private subscription link on `/schedule`, which includes them. It works without signing in,
so it's a secret: **Reset link** cancels it. Once someone has copied a Meet link or imported
the private feed, removing them from the class can't take back what they already have.
Use Google Meet's own admission controls for the room itself.

## Assignments and the GitHub App

Run `pnpm db:migrate` once to add what this needs.

Sign-in with GitHub uses an **OAuth App**. Reviewing pull requests needs a second thing, a
**GitHub App**.

### Create the GitHub App

On GitHub: **Settings → Developer settings → GitHub Apps → New GitHub App** (on your account
for testing, or in the school's organisation).

| Field                | Value                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------- |
| Name                 | Anything not taken, e.g. "Solana School Reviews (dev)"                                                     |
| Homepage URL         | `http://localhost:3000`                                                                                    |
| Callback URL         | Leave blank                                                                                                |
| Webhook URL          | Your site's `/api/webhooks/github`. On your computer, a relay address (below)                              |
| Webhook secret       | At least 20 random characters                                                                              |
| Permissions          | Pull requests: read and write. Contents: read (read and write only to merge). Checks: read. Metadata: read |
| Subscribe to events  | Pull request, Pull request review, Check suite                                                             |
| Where can it be used | Only on this account                                                                                       |

After creating it:

1. Note the **App ID**.
2. **Generate a private key**. A `.pem` file downloads. Keep it out of the project folder. In
   PowerShell, this copies it as the single line the app expects:
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\key.pem")) | Set-Clipboard
   ```
3. **Install App** on the account that owns the assignment repository, choosing that
   repository. The number at the end of the installation page's address is the
   **installation ID**.
4. Put these in `.env.local` and restart the site:
   ```
   GITHUB_APP_ID=
   GITHUB_APP_PRIVATE_KEY=
   GITHUB_APP_WEBHOOK_SECRET=
   GITHUB_APP_INSTALLATION_ID=
   ```

### Webhooks on your computer

GitHub can't reach `localhost`. GitHub's documentation suggests the relay
[smee.io](https://smee.io) for development: open it, choose **Start a new channel**, use the
channel's address as the App's **Webhook URL**, and leave this running next to `pnpm dev`:

```sh
pnpm dlx smee-client --url https://smee.io/your-channel --target http://localhost:3000/api/webhooks/github
```

Everything GitHub sends passes through that third-party service, and anyone who knows the
channel address can watch it. Use it with a throwaway test repository only. The signature
check still applies, so the relay can't forge events. In production, point the webhook at your
site directly.

### How it works

- **Staff → Assignments** (TAs and mentors): class, title, short name, brief, repository,
  optional starter template, due date, points, required and published. A saved assignment
  shows whether the App can reach its repository.
- **Matching:** the pull request's author is matched by the GitHub account they connected on
  the site, and they must be a student in the class. If several assignments share a repository,
  a label `assignment:<short-name>` decides, then a branch with that name, then a title starting
  `[short-name]`. With one assignment, no hint is needed. What can't be placed goes to
  **Unmatched**.
- **Review:** Approve posts an approving review and the `approved` label, and merges only if
  you tick the box. Request changes posts your comment. The comment is public wherever the
  repository is. If new commits arrived since you opened the page, you're asked to look again.
- **Reviews made on GitHub** count only if the reviewer is staff on the site and has connected
  that GitHub account. Anyone can review a public pull request, so all others are ignored.
- **Statuses:** new commits or a re-request send "changes requested" back into review. Merged
  but unapproved work stays in the queue. An approval stays tied to the approved commit.
- **Points** are awarded once per assignment.
- **Emails** go out for "approved" and "changes requested".

## Student area

Run `pnpm db:migrate` once: it gives points for attendance recorded earlier.

- **Dashboard:** next session, assignments due, and for each class the attendance percentage,
  leaderboard rank and certificate checklist; plus badges and recent updates.
- **Certificate checklist:** every published _required_ assignment approved, attendance at the
  class's threshold, a Demo Day marked present, and a wallet linked. Before any required
  assignment is published, that line isn't ticked (unless the class is completed). During a
  class, attendance reads "so far".
- **Points:** an approved assignment earns its own points, and each session marked present
  earns 5. Changing a mark takes the points back.
- **Leaderboard:** for students of the class. Hiding your name shows "Anonymous builder" and
  hides your badges; your rank and points stay.
- **Graduating:** **Staff → Students** shows each student's checklist. Mentors can graduate
  anyone, with a warning if requirements are missing, and can undo it.
- **Alumni** can edit their profile (public only if they tick it, and then changes are live
  at once) and write one review per class. A new or edited review waits for moderation.
- **Demo Day:** one project per student per class, shared by the team. Students save drafts
  and submit; mentors publish and set placements in **Demo Day showcase**. Published projects
  are locked for students. A class page shows its gallery once the class is **completed**; a
  project also shows on its builders' visible alumni profiles.
- **Office hours:** **Staff → Office hours** takes a Cal.com link (TAs their own, mentors
  anyone's). Cal.com's script loads only when a student presses **Book a time**.

### Session materials

Add them on a session's edit page. Links work with no setup. To upload files:

1. In Supabase, **Storage → New bucket**, name it `materials`, and leave **Public bucket off**.
2. Set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`. The service role key
   can do anything in your project: never share it or give it a `NEXT_PUBLIC_` name.

The site checks that the bucket is private before uploading. Downloads check the person's
place in the class, then use a link that expires after a minute. Files can be 4 MB at most.

## Known limits

- `pnpm build` needs `DATABASE_URL`, because pages are prerendered from the database.
- Badges can't be defined or awarded yet (phase 11); the dashboard and leaderboard show any
  that exist. The certificate page also arrives then.
- A profile staff created for a past alumnus can't be connected to that person's account.
- If a mentor hides an alumni profile, its owner can make it visible again.
- Students can't upload photos for profiles or projects; staff can add them.
- Deleting a whole session leaves its uploaded files in Storage. They stay private.
- An approval can't be undone from the site.
- Without Inngest, a failed GitHub event isn't retried automatically: use **Retry unprocessed
  events** on the Pull requests page.
- Discord roles aren't managed by the site (phase 12 was skipped), so staff assign them by hand.
  A class's Discord role ID setting has no effect.
- Without Upstash credentials, rate limits are kept per server instance. Set them in production.
- An unknown class, update or profile shows "not found" with `noindex`, but status 200,
  because the page has already started streaming.

## Setup

Requires Node 20.9 or later and pnpm (`npm i -g pnpm`).
The licensed brand fonts aren't in git: put them in `app/fonts/` first (see its README).

```sh
pnpm install
cp .env.example .env.local   # set DATABASE_URL
pnpm db:migrate
pnpm db:seed                 # safe to re-run; never overwrites existing rows
pnpm dev
```

`DATABASE_URL` is a Postgres connection string. For Supabase, copy it from **Connect** in the
project dashboard. The app disables prepared statements, so the transaction-mode pooler works.

The component styleguide is at <http://localhost:3000/_styleguide>. It returns 404 in production.
(Its folder is named `%5Fstyleguide` because Next.js treats `_folders` as private.)

## Checks

```sh
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test
```

The tests migrate and seed an in-memory database, so they need no database server.

## Database changes

Edit `lib/db/schema/`, then run `pnpm db:generate` and commit the new file in `drizzle/`.
Every table must call `.enableRLS()`; a test checks this.

## Decisions that differ from, or add to, the spec

- **Branding** follows the Solana Foundation palette, logo and ABC Diatype (SPEC §5.1 and §11).
  Anton stays for the giant headlines. A slightly lighter grey than the brand's subtle grey is
  used for small text, so it passes WCAG AA.
- **`alumni_cohorts`** is an extra table. Alumni from before the site existed have no user account,
  so `cohort_members` cannot record their cohort (§6.9).
- **Staff second step** is an authenticator app. Passkeys (the spec's other option) aren't built,
  and the `admin.<domain>` subdomain option isn't either; use `STAFF_PATH`.
- **Markdown** is edited in a plain text box, checked with Preview, not a rich editor.
- **`content_drafts`** is an extra table, for drafts of content that is already live.
- **`email_outbox`** is an extra table, so an email is never queued twice and can be retried.
- **Announcements** are one background job per recipient, not a single batch job, so a failure
  retries only that address.
- **Assignment extras:** columns beyond §7 record each pull request's repository, author and CI
  results, and what happened to each webhook. Only pull requests on assignment repositories
  reach the unmatched queue.
- **Create my repo** opens GitHub's own "Use this template" page, so the App needs no
  permission to create repositories.
- **Own work:** a TA can't approve their own submission. A mentor can.
- **Spring and summer** use a sparkle sticker, since there is no art for them yet.
- **Next.js 16** uses Cache Components and renames middleware to `proxy.ts`. Read
  `node_modules/next/dist/docs/` before adding data fetching or the §4.4 route protection.
