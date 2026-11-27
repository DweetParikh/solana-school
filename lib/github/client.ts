/**
 * The few GitHub calls the app makes, with the App's installation token. Reviews take a
 * client as an argument, so tests run them against a fake.
 */
import { App } from "@octokit/app";
import { ciState, combineCi, type CiState } from "./events";

export type LivePull = {
  title: string;
  headSha: string;
  state: "open" | "closed";
  merged: boolean;
  updatedAt: Date;
};

export type GitHubClient = {
  getPull(repo: string, number: number): Promise<LivePull>;
  createReview(
    repo: string,
    number: number,
    review: { event: "APPROVE" | "REQUEST_CHANGES"; body?: string; commitId: string },
  ): Promise<{ id: string }>;
  addLabel(repo: string, number: number, label: string): Promise<void>;
  /** Merges only if the pull request is still at `sha`. */
  merge(repo: string, number: number, sha: string): Promise<void>;
  checks(repo: string, sha: string): Promise<CiState | "none">;
  canAccess(repo: string): Promise<boolean>;
};

export class GitHubError extends Error {}

const advice: Record<number, string> = {
  401: "GitHub rejected the App's credentials. Check GITHUB_APP_ID and the private key.",
  403: "GitHub refused. Check the App's permissions, and accept any new ones on its installation.",
  404: "GitHub couldn't find it. Is the App installed on this repository, with the right installation ID?",
  405: "GitHub says this pull request can't be merged (conflicts, or branch rules).",
  409: "The pull request changed while merging.",
  422: "GitHub wouldn't accept that for this pull request.",
};

/** Turns an API error into advice. GitHub's own text isn't passed on. */
function explain(error: unknown): GitHubError {
  const status = (error as { status?: number }).status;
  return new GitHubError(advice[status ?? 0] ?? "Couldn't reach GitHub. Try again in a moment.", {
    cause: error,
  });
}

/** The key as downloaded (with real or "\n" line breaks), or that file in base64. */
export function parsePrivateKey(value: string) {
  const text = value.includes("-----BEGIN") ? value : Buffer.from(value, "base64").toString("utf8");
  const key = text.replaceAll("\\n", "\n").trim();
  return /^-----BEGIN [A-Z ]*PRIVATE KEY-----\n[\s\S]+\n-----END [A-Z ]*PRIVATE KEY-----$/.test(
    key.replaceAll("\r", ""),
  )
    ? key
    : null;
}

export function createGitHubClient(settings: {
  appId: string;
  privateKey: string;
  installationId: number;
}): GitHubClient {
  const app = new App({ appId: settings.appId, privateKey: settings.privateKey });

  async function call<T>(
    route: string,
    repo: string,
    parameters: Record<string, unknown> = {},
  ): Promise<T> {
    const [owner, name] = repo.split("/");
    try {
      const octokit = await app.getInstallationOctokit(settings.installationId);
      const response = await octokit.request(route, {
        owner,
        repo: name,
        ...parameters,
        request: { signal: AbortSignal.timeout(15_000) },
      });
      return response.data as T;
    } catch (error) {
      throw explain(error);
    }
  }

  const pulls = "/repos/{owner}/{repo}/pulls/{pull_number}";

  return {
    async getPull(repo, number) {
      const data = await call<{
        title: string;
        head: { sha: string };
        state: "open" | "closed";
        merged: boolean;
        updated_at: string;
      }>(`GET ${pulls}`, repo, { pull_number: number });
      return {
        title: data.title.slice(0, 300),
        headSha: data.head.sha,
        state: data.state,
        merged: data.merged,
        updatedAt: new Date(data.updated_at),
      };
    },
    async createReview(repo, number, { event, body, commitId }) {
      const data = await call<{ id: number }>(`POST ${pulls}/reviews`, repo, {
        pull_number: number,
        event,
        body,
        commit_id: commitId,
      });
      return { id: String(data.id) };
    },
    async addLabel(repo, number, label) {
      await call("POST /repos/{owner}/{repo}/issues/{issue_number}/labels", repo, {
        issue_number: number,
        labels: [label],
      });
    },
    async merge(repo, number, sha) {
      await call(`PUT ${pulls}/merge`, repo, { pull_number: number, sha });
    },
    async checks(repo, sha) {
      const data = await call<{ check_runs: { conclusion: string | null }[] }>(
        "GET /repos/{owner}/{repo}/commits/{ref}/check-runs",
        repo,
        { ref: sha, per_page: 100 },
      );
      return combineCi(data.check_runs.map((run) => ciState(run.conclusion)));
    },
    async canAccess(repo) {
      try {
        // Reading pull requests proves the installation covers the repository.
        await call("GET /repos/{owner}/{repo}/pulls", repo, { per_page: 1 });
        return true;
      } catch (error) {
        if (error instanceof GitHubError) return false;
        throw error;
      }
    },
  };
}
