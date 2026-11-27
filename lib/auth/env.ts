import { env } from "@/lib/env";
import type { OAuthProvider } from "./providers";

const pair = (clientId?: string, clientSecret?: string) =>
  clientId && clientSecret ? { clientId, clientSecret } : undefined;

/** A provider is switched on once both of its keys are set. */
export const oauthKeys: Partial<Record<OAuthProvider, { clientId: string; clientSecret: string }>> =
  {
    github: pair(env.AUTH_GITHUB_ID, env.AUTH_GITHUB_SECRET),
    twitter: pair(env.AUTH_TWITTER_ID, env.AUTH_TWITTER_SECRET),
    google: pair(env.AUTH_GOOGLE_ID, env.AUTH_GOOGLE_SECRET),
  };

/** The domain comes from configuration, never from the request's Host header. */
export const siwsConfig = {
  domain: new URL(env.NEXT_PUBLIC_SITE_URL).host,
  chainId: env.NEXT_PUBLIC_SOLANA_CLUSTER,
};
