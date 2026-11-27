# Solana School

The website for Solana School's cohort-based developer classes. `SPEC.md` is the build spec, and
the design references are in `docs/deisgn/`.

## Status (SPEC §14)

| Phase                                     | State                                                                                                                                                          |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1–3. Scaffold, brand components, database | Done.                                                                                                                                                          |
| 4. Public pages                           | Done: home, class pages, syllabus, updates, reviews, people, FAQ and waitlist signup.                                                                          |
| 5. Sign-in                                | Built: GitHub, X, Google, Solana wallet, account linking and route protection. The OAuth providers need keys and haven't been tried against the real services. |
| 6–14                                      | Not started. `/schedule` and `/apply` are "coming soon" pages.                                                                                                 |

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
  an early redirect. Staff roles fail closed until phase 6 adds the second sign-in step.
- Wallets are detected through Wallet Standard. The picker is our own, not
  `wallet-adapter-react-ui`.

## Editing content (until the admin area exists)

Edit rows in Supabase's **Table Editor**. Pages pick up changes after about a minute; reload twice.

- Only published rows appear: `published` (FAQ, team, syllabus), `visible` (alumni),
  `status = approved` (reviews), `status = published` (posts and Demo Day projects).
- Section headings and "How class works" are in `site_settings`, key `site_copy`.
  Run `pnpm db:seed` once if that row is missing; built-in defaults are used until then.
- Which cohort is "next" and "current" is `site_settings`, key `cohort_pointers`.
- Images must be site files or public Supabase Storage URLs. Others are ignored.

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
- **Spring and summer** use a sparkle sticker, since there is no art for them yet.
- **Next.js 16** uses Cache Components and renames middleware to `proxy.ts`. Read
  `node_modules/next/dist/docs/` before adding data fetching or the §4.4 route protection.
