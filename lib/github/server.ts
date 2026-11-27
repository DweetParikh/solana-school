/** The App's settings from the environment. */
import "server-only";
import { env } from "@/lib/env";
import { createGitHubClient, parsePrivateKey, type GitHubClient } from "./client";

const globalForGitHub = globalThis as unknown as { github?: GitHubClient };

/** Null until the App ID, private key and installation ID are all set. */
export function githubClient() {
  if (globalForGitHub.github) return globalForGitHub.github;
  const appId = env.GITHUB_APP_ID;
  const installationId = Number(env.GITHUB_APP_INSTALLATION_ID);
  const privateKey = parsePrivateKey(env.GITHUB_APP_PRIVATE_KEY ?? "");
  if (!appId || !privateKey || !Number.isInteger(installationId) || installationId <= 0) {
    return null;
  }
  return (globalForGitHub.github = createGitHubClient({ appId, privateKey, installationId }));
}

/** A short webhook secret could be guessed and used to fake events, so it counts as unset. */
export function webhookSettings() {
  const secret = env.GITHUB_APP_WEBHOOK_SECRET;
  return secret && secret.length >= 20
    ? { secret, installationId: env.GITHUB_APP_INSTALLATION_ID }
    : null;
}
