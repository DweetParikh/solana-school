# Solana School

The website for Solana School's cohort-based developer classes. `SPEC.md` is the build spec, and
the design references are in `docs/deisgn/`.

## Status (SPEC §14)

| Phase                                     | State                                                                                                                                                                         |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1–3. Scaffold, brand components, database | Done.                                                                                                                                                                         |
| 4. Public pages                           | Done: home, class pages, syllabus, updates, reviews, people, FAQ and waitlist signup.                                                                                         |
| 5. Sign-in                                | Built: GitHub, X, Google, Solana wallet, account linking and route protection. The OAuth providers need keys and haven't been tried against the real services.                |
| 6. Staff area                             | Built: hidden sign-in with authenticator, content editors, drafts, uploads, waitlist export, staff roles and audit log. Not yet tried in a browser with a real staff account. |
| 7–14                                      | Not started. `/schedule` and `/apply` are "coming soon" pages.                                                                                                                |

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
- Staff & roles, content and exports are mentor-only. TAs see the overview until phases 7–9
  add their class-running tools.
- Changes, uploads, exports and staff sign-ins are recorded in the audit log.

## Known limits

- `pnpm build` needs `DATABASE_URL`, because pages are prerendered from the database.
- Waitlist signups are stored unconfirmed. The confirmation email arrives with phase 7.
- Without Upstash credentials, rate limits are kept per server instance. Set them in production.
- An unknown class, update or profile shows "not found" with `noindex`, but status 200,
  because the page has already started streaming.

## Setup

Requires Node 20.9 or later and pnpm (`npm i -g pnpm`).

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

- **Colours** come from the mockup HTML. `dim` is lighter than the mockup's so small text passes
  WCAG AA.
- **Logo** uses the mockups' leaf mark all year. §5.1 mentions a seasonal icon, but the winter
  mockup shows the leaf.
- **`alumni_cohorts`** is an extra table. Alumni from before the site existed have no user account,
  so `cohort_members` cannot record their cohort (§6.9).
- **Staff second step** is an authenticator app. Passkeys (the spec's other option) aren't built,
  and the `admin.<domain>` subdomain option isn't either; use `STAFF_PATH`.
- **Markdown** is edited in a plain text box, checked with Preview, not a rich editor.
- **`content_drafts`** is an extra table, for drafts of content that is already live.
- **Spring and summer** use a sparkle sticker, since there is no art for them yet.
- **Next.js 16** uses Cache Components and renames middleware to `proxy.ts`. Read
  `node_modules/next/dist/docs/` before adding data fetching or the §4.4 route protection.
