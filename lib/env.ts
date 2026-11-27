import { z } from "zod";
import { staffPathFrom } from "./admin/path-rules";

/** Blank values in .env files count as "not set". */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === "" ? undefined : v), schema.optional());

/**
 * Variables the app reads today. Later phases add theirs here as the features land;
 * `.env.example` already lists the full set.
 */
const schema = z.object({
  NEXT_PUBLIC_SITE_URL: optional(z.url()),
  NEXT_PUBLIC_DISCORD_INVITE_URL: optional(z.url()),
  DATABASE_URL: optional(z.string()),
  AUTH_SECRET: optional(z.string()),
  AUTH_GITHUB_ID: optional(z.string()),
  AUTH_GITHUB_SECRET: optional(z.string()),
  AUTH_TWITTER_ID: optional(z.string()),
  AUTH_TWITTER_SECRET: optional(z.string()),
  AUTH_GOOGLE_ID: optional(z.string()),
  AUTH_GOOGLE_SECRET: optional(z.string()),
  NEXT_PUBLIC_SOLANA_CLUSTER: optional(z.enum(["devnet", "testnet", "mainnet-beta"])),
  STAFF_PATH: optional(z.string()),
  ENCRYPTION_KEY: optional(z.string()),
  SUPABASE_SERVICE_ROLE_KEY: optional(z.string()),
  SUPABASE_URL: optional(z.url()),
  UPSTASH_REDIS_REST_URL: optional(z.url()),
  UPSTASH_REDIS_REST_TOKEN: optional(z.string()),
  RESEND_API_KEY: optional(z.string()),
  EMAIL_FROM: optional(z.string()),
  INNGEST_EVENT_KEY: optional(z.string()),
  INNGEST_SIGNING_KEY: optional(z.string()),
  INNGEST_DEV: optional(z.string()),
  GITHUB_APP_ID: optional(z.string()),
  GITHUB_APP_PRIVATE_KEY: optional(z.string()),
  GITHUB_APP_WEBHOOK_SECRET: optional(z.string()),
  GITHUB_APP_INSTALLATION_ID: optional(z.string()),
});

const parsed = schema.parse({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_DISCORD_INVITE_URL: process.env.NEXT_PUBLIC_DISCORD_INVITE_URL,
  DATABASE_URL: process.env.DATABASE_URL,
  AUTH_SECRET: process.env.AUTH_SECRET,
  AUTH_GITHUB_ID: process.env.AUTH_GITHUB_ID,
  AUTH_GITHUB_SECRET: process.env.AUTH_GITHUB_SECRET,
  AUTH_TWITTER_ID: process.env.AUTH_TWITTER_ID,
  AUTH_TWITTER_SECRET: process.env.AUTH_TWITTER_SECRET,
  AUTH_GOOGLE_ID: process.env.AUTH_GOOGLE_ID,
  AUTH_GOOGLE_SECRET: process.env.AUTH_GOOGLE_SECRET,
  NEXT_PUBLIC_SOLANA_CLUSTER: process.env.NEXT_PUBLIC_SOLANA_CLUSTER,
  STAFF_PATH: process.env.STAFF_PATH,
  ENCRYPTION_KEY: process.env.ENCRYPTION_KEY,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_URL: process.env.SUPABASE_URL,
  UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  EMAIL_FROM: process.env.EMAIL_FROM,
  INNGEST_EVENT_KEY: process.env.INNGEST_EVENT_KEY,
  INNGEST_SIGNING_KEY: process.env.INNGEST_SIGNING_KEY,
  INNGEST_DEV: process.env.INNGEST_DEV,
  GITHUB_APP_ID: process.env.GITHUB_APP_ID,
  GITHUB_APP_PRIVATE_KEY: process.env.GITHUB_APP_PRIVATE_KEY,
  GITHUB_APP_WEBHOOK_SECRET: process.env.GITHUB_APP_WEBHOOK_SECRET,
  GITHUB_APP_INSTALLATION_ID: process.env.GITHUB_APP_INSTALLATION_ID,
});

/** A short secret could be guessed and used to forge sessions, so it counts as unset. */
const MIN_SECRET_LENGTH = 32;
const secretTooShort =
  parsed.AUTH_SECRET !== undefined && parsed.AUTH_SECRET.length < MIN_SECRET_LENGTH;
if (secretTooShort) {
  console.warn(
    `AUTH_SECRET is shorter than ${MIN_SECRET_LENGTH} characters, so sign-in is off. See README.md.`,
  );
}

export const env = {
  ...parsed,
  ENCRYPTION_KEY:
    (parsed.ENCRYPTION_KEY?.length ?? 0) >= MIN_SECRET_LENGTH ? parsed.ENCRYPTION_KEY : undefined,
  STAFF_PATH: staffPathFrom(parsed.STAFF_PATH),
  AUTH_SECRET: secretTooShort ? undefined : parsed.AUTH_SECRET,
  NEXT_PUBLIC_SOLANA_CLUSTER: parsed.NEXT_PUBLIC_SOLANA_CLUSTER ?? "devnet",
  NEXT_PUBLIC_SITE_URL: parsed.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  NEXT_PUBLIC_DISCORD_INVITE_URL:
    parsed.NEXT_PUBLIC_DISCORD_INVITE_URL ?? "https://discord.gg/nZqAVPbcA",
};
