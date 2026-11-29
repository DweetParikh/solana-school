/**
 * Cached reads for public pages. Admin saves will call `updateTag(CONTENT_TAG)` (phase 6).
 * Until then, edits made directly in the database appear after about a minute.
 */
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { applicationsAreOpen, countdownTarget, stateLine } from "@/lib/cohort-state";
import { getDb } from "@/lib/db/client";
import * as q from "@/lib/db/queries/public";

export const CONTENT_TAG = "content";

function contentCache() {
  cacheTag(CONTENT_TAG);
  // `stale` under 5 minutes would drop this data from Next's reusable app shell, which
  // raises "URL data" errors in development. The server still refreshes every minute.
  cacheLife({ stale: 300, revalidate: 60, expire: 3600 });
}

/** Cohorts, which of them is next/current, and site copy. */
export async function getSite() {
  "use cache";
  contentCache();
  const db = getDb();
  const [rows, { pointers, copy, sublabel }, socialLinks] = await Promise.all([
    q.listCohorts(db),
    q.getSettings(db),
    q.listSocialLinks(db),
  ]);

  // Time-dependent values are worked out here, so they refresh with the cache.
  const now = new Date();
  const cohorts = rows.map((cohort) => {
    const open = applicationsAreOpen(cohort, now);
    return {
      ...cohort,
      applyOpen: open,
      stateLine: stateLine(cohort, now, cohort.hero.stateLine),
      countdown: countdownTarget(cohort, now),
    };
  });

  const find = (slug?: string) => cohorts.find((c) => c.slug === slug);
  const next = find(pointers.next) ?? cohorts.find((c) => c.status !== "completed") ?? cohorts[0];
  const current =
    find(pointers.current) ??
    cohorts.find((c) => c.status === "in_session") ??
    cohorts.find((c) => c.status === "completed") ??
    next;

  // Worked out inside the cache: a page can't read the clock while prerendering.
  const year = now.getUTCFullYear();

  return { cohorts, next, current, copy, sublabel, year, socialLinks };
}

export type SiteData = Awaited<ReturnType<typeof getSite>>;
export type SiteCohort = SiteData["cohorts"][number];

export async function getSyllabus(cohortId: string) {
  "use cache";
  contentCache();
  return q.listSyllabus(getDb(), cohortId);
}

export async function getSessions(cohortId: string) {
  "use cache";
  contentCache();
  return q.listPublicSessions(getDb(), cohortId);
}

export async function getTeam(cohortId: string | null) {
  "use cache";
  contentCache();
  return q.listTeam(getDb(), cohortId);
}

export async function getPosts(limit?: number) {
  "use cache";
  contentCache();
  return q.listPosts(getDb(), new Date(), limit);
}

export async function getPostBySlug(slug: string) {
  "use cache";
  contentCache();
  return q.getPost(getDb(), slug, new Date());
}

export async function getReviews(filter?: { cohortId?: string; featuredOnly?: boolean }) {
  "use cache";
  contentCache();
  return q.listApprovedReviews(getDb(), filter);
}

export async function getProjects(filter?: { cohortId?: string; winnersOnly?: boolean }) {
  "use cache";
  contentCache();
  return q.listProjects(getDb(), filter);
}

export async function getAlumniList() {
  "use cache";
  contentCache();
  return q.listAlumni(getDb());
}

export async function getAlumniProfile(handle: string) {
  "use cache";
  contentCache();
  return q.getAlumnus(getDb(), handle);
}

export async function getFaqs() {
  "use cache";
  contentCache();
  return q.listFaqs(getDb());
}
