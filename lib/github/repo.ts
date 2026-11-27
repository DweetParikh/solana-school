/** Repository names, stored as lowercase "owner/name" because GitHub ignores case. */
const NAME = /^[a-z0-9](?:[a-z0-9-]{0,38})\/(?!\.{1,2}$)[a-z0-9._-]{1,100}$/;

/** Accepts "owner/name" or a pasted github.com address. Null if it's neither. */
export function parseRepo(value: string) {
  const name = value
    .trim()
    .toLowerCase()
    .replace(/^https:\/\/github\.com\//, "")
    .replace(/\/$/, "")
    .replace(/\.git$/, "");
  return NAME.test(name) ? name : null;
}

/** Built from checked parts, never copied from a webhook. */
export const repoUrl = (repo: string) => `https://github.com/${repo}`;
export const pullUrl = (repo: string, number: number) => `${repoUrl(repo)}/pull/${number}`;
/** GitHub's own "Use this template" page: it makes the copy under the student's account. */
export const templateUrl = (repo: string) => `${repoUrl(repo)}/generate`;
