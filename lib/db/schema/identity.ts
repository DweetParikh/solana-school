/**
 * RLS is enabled on every table with no policies, so Supabase's anon/authenticated
 * roles can read nothing. All access goes through server code, which authorises it.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { base, timestamptz } from "./columns";

export const staffRole = pgEnum("staff_role", ["ta", "mentor"]);
export const accountProvider = pgEnum("account_provider", [
  "github",
  "twitter",
  "google",
  "solana",
  "discord",
]);

export const users = pgTable("users", {
  ...base(),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamptz("email_verified"), // required by the Auth.js adapter
  image: text("image"),
  staffRole: staffRole("staff_role"),
  staff2faEnabled: boolean("staff_2fa_enabled").notNull().default(false),
  leaderboardOptOut: boolean("leaderboard_opt_out").notNull().default(false),
  /** Raising this cancels the user's private calendar link and issues a new one. */
  calendarVersion: integer("calendar_version").notNull().default(0),
}).enableRLS();

const userRef = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const accounts = pgTable(
  "accounts",
  {
    ...base(),
    userId: userRef(),
    type: text("type").notNull().default("oauth"),
    provider: accountProvider("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    username: text("username"),
    // Tokens are stored encrypted with ENCRYPTION_KEY, and only where needed.
    accessTokenEncrypted: text("access_token_encrypted"),
    refreshTokenEncrypted: text("refresh_token_encrypted"),
    expiresAt: integer("expires_at"),
    scope: text("scope"),
  },
  (t) => [
    unique("accounts_provider_account_unique").on(t.provider, t.providerAccountId),
    index("accounts_user_idx").on(t.userId),
  ],
).enableRLS();

export const authSessions = pgTable(
  "auth_sessions",
  {
    ...base(),
    sessionToken: text("session_token").notNull().unique(),
    userId: userRef(),
    expires: timestamptz("expires").notNull(),
  },
  (t) => [index("auth_sessions_user_idx").on(t.userId)],
).enableRLS();

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    ...base(),
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamptz("expires").notNull(),
  },
  (t) => [unique("verification_tokens_unique").on(t.identifier, t.token)],
).enableRLS();

export const siwsNonces = pgTable("siws_nonces", {
  ...base(),
  nonce: text("nonce").notNull().unique(),
  expiresAt: timestamptz("expires_at").notNull(),
  usedAt: timestamptz("used_at"),
}).enableRLS();

export const staffAllowlist = pgTable(
  "staff_allowlist",
  {
    ...base(),
    email: text("email").unique(),
    githubLogin: text("github_login").unique(),
    intendedRole: staffRole("intended_role").notNull(),
    addedBy: uuid("added_by").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    check("staff_allowlist_identity", sql`${t.email} is not null or ${t.githubLogin} is not null`),
  ],
).enableRLS();

export const staffProfiles = pgTable("staff_profiles", {
  ...base(),
  userId: userRef().unique(),
  calLink: text("cal_link"),
  displayOrder: integer("display_order").notNull().default(0),
}).enableRLS();

export const webauthnCredentials = pgTable(
  "webauthn_credentials",
  {
    ...base(),
    userId: userRef(),
    credentialId: text("credential_id").notNull().unique(),
    publicKey: text("public_key").notNull(),
    counter: integer("counter").notNull().default(0),
    transports: text("transports").array(),
  },
  (t) => [index("webauthn_credentials_user_idx").on(t.userId)],
).enableRLS();

export const totpSecrets = pgTable("totp_secrets", {
  ...base(),
  userId: userRef().unique(),
  secretEncrypted: text("secret_encrypted").notNull(),
  /** The last accepted 30-second step, so a code can never be replayed. */
  lastUsedStep: bigint("last_used_step", { mode: "number" }),
  confirmedAt: timestamptz("confirmed_at"),
}).enableRLS();
