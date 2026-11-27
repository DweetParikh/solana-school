/** Background jobs (SPEC §8). Optional on your computer; recommended in production. */
import "server-only";
import { Inngest } from "inngest";
import { env } from "@/lib/env";

const production = process.env.NODE_ENV === "production";

/**
 * Dev-server mode skips signature checks, so it can never be switched on in production.
 */
const devMode = !production && Boolean(env.INNGEST_DEV);

export const jobsConfigured = devMode || Boolean(env.INNGEST_EVENT_KEY && env.INNGEST_SIGNING_KEY);

export const inngest = new Inngest({
  id: "solana-school",
  isDev: devMode,
  eventKey: env.INNGEST_EVENT_KEY,
  signingKey: env.INNGEST_SIGNING_KEY,
});

export const EMAIL_QUEUED = "email/queued";
export const GITHUB_RECEIVED = "github/received";
