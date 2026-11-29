/**
 * Everything anonymous visitors can read. Each query filters to published/approved rows
 * and picks columns explicitly where a table holds private ones.
 */
import { and, asc, desc, eq, inArray, isNull, lte, ne, or } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { headerSublabel, parseSiteCopy } from "../../site-copy";
import * as s from "../schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof s>;

const publicCohortColumns = {
  discordRoleId: false,
  certificateCollectionAddress: false,
  badgeCollectionAddress: false,
} as const;

export function listCohorts(db: Db) {
  return db.query.cohorts.findMany({
    columns: publicCohortColumns,
    orderBy: [desc(s.cohorts.year), desc(s.cohorts.startDate)],
  });
}

export type PublicCohort = Awaited<ReturnType<typeof listCohorts>>[number];

export async function getSettings(db: Db) {
  const rows = await db
    .select({ key: s.siteSettings.key, value: s.siteSettings.value })
    .from(s.siteSettings)
    .where(inArray(s.siteSettings.key, ["cohort_pointers", "site_copy", "header_sublabel"]));
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  const pointers = (byKey.get("cohort_pointers") ?? {}) as { next?: string; current?: string };
  return {
    pointers,
    copy: parseSiteCopy(byKey.get("site_copy")),
    sublabel: headerSublabel(byKey.get("header_sublabel")),
  };
}

export function listSocialLinks(db: Db) {
  return (
    db
      .select({ platform: s.socialLinks.platform, url: s.socialLinks.url })
      .from(s.socialLinks)
      .where(eq(s.socialLinks.visible, true))
      // Equal order numbers fall back to the enum's order.
      .orderBy(asc(s.socialLinks.order), asc(s.socialLinks.platform))
  );
}

export function listSyllabus(db: Db, cohortId: string) {
  return db
    .select({
      id: s.syllabusItems.id,
      week: s.syllabusItems.week,
      title: s.syllabusItems.title,
      summary: s.syllabusItems.summary,
      topics: s.syllabusItems.topics,
    })
    .from(s.syllabusItems)
    .where(and(eq(s.syllabusItems.cohortId, cohortId), eq(s.syllabusItems.published, true)))
    .orderBy(asc(s.syllabusItems.order));
}

/** No `meet_url`: it is only ever resolved for authorised viewers (SPEC §6.3). */
export function listPublicSessions(db: Db, cohortId: string) {
  return db
    .select({
      id: s.classSessions.id,
      week: s.classSessions.week,
      title: s.classSessions.title,
      startsAt: s.classSessions.startsAt,
      durationMin: s.classSessions.durationMin,
      isDemoDay: s.classSessions.isDemoDay,
    })
    .from(s.classSessions)
    .where(eq(s.classSessions.cohortId, cohortId))
    .orderBy(asc(s.classSessions.startsAt));
}

/** A cohort's team plus evergreen members; `null` returns evergreen members only. */
export function listTeam(db: Db, cohortId: string | null) {
  const inCohort = cohortId
    ? or(eq(s.teamMembers.cohortId, cohortId), isNull(s.teamMembers.cohortId))
    : isNull(s.teamMembers.cohortId);
  return db
    .select({
      id: s.teamMembers.id,
      name: s.teamMembers.name,
      roleLine: s.teamMembers.roleLine,
      group: s.teamMembers.group,
      bio: s.teamMembers.bio,
      photoUrl: s.teamMembers.photoUrl,
      ringColor: s.teamMembers.ringColor,
    })
    .from(s.teamMembers)
    .where(and(inCohort, eq(s.teamMembers.published, true)))
    .orderBy(asc(s.teamMembers.order));
}

/** Published posts, including scheduled ones whose time has arrived. */
const livePost = (now: Date) =>
  or(
    and(
      eq(s.posts.status, "published"),
      or(isNull(s.posts.publishAt), lte(s.posts.publishAt, now)),
    ),
    and(eq(s.posts.status, "scheduled"), lte(s.posts.publishAt, now)),
  );

const postColumns = {
  slug: s.posts.slug,
  title: s.posts.title,
  excerpt: s.posts.excerpt,
  coverImage: s.posts.coverImage,
  publishAt: s.posts.publishAt,
  createdAt: s.posts.createdAt,
};

export async function listPosts(db: Db, now: Date, limit = 100) {
  const rows = await db.select(postColumns).from(s.posts).where(livePost(now));
  return rows
    .map(({ publishAt, createdAt, ...post }) => ({ ...post, date: publishAt ?? createdAt }))
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, limit);
}

export async function getPost(db: Db, slug: string, now: Date) {
  const [post] = await db
    .select({ ...postColumns, body: s.posts.body })
    .from(s.posts)
    .where(and(eq(s.posts.slug, slug), livePost(now)));
  if (!post) return null;
  const { publishAt, createdAt, ...rest } = post;
  return { ...rest, date: publishAt ?? createdAt };
}

export function listApprovedReviews(
  db: Db,
  { cohortId, featuredOnly = false }: { cohortId?: string; featuredOnly?: boolean } = {},
) {
  return db
    .select({
      id: s.reviews.id,
      body: s.reviews.body,
      authorName: s.reviews.authorName,
      authorSubtitle: s.reviews.authorSubtitle,
      borderColor: s.reviews.borderColor,
    })
    .from(s.reviews)
    .where(
      and(
        eq(s.reviews.status, "approved"),
        cohortId ? eq(s.reviews.cohortId, cohortId) : undefined,
        featuredOnly ? eq(s.reviews.featured, true) : undefined,
      ),
    )
    .orderBy(desc(s.reviews.featured), desc(s.reviews.createdAt), asc(s.reviews.id));
}

const placementRank = {
  winner_1: 1,
  winner_2: 2,
  winner_3: 3,
  honorable_mention: 4,
  none: 5,
} as const;

/** Published Demo Day projects with their builders, winners first. */
export async function listProjects(
  db: Db,
  { cohortId, winnersOnly = false }: { cohortId?: string; winnersOnly?: boolean } = {},
) {
  const projects = await db
    .select()
    .from(s.demoProjects)
    .where(
      and(
        eq(s.demoProjects.status, "published"),
        cohortId ? eq(s.demoProjects.cohortId, cohortId) : undefined,
        winnersOnly ? ne(s.demoProjects.placement, "none") : undefined,
      ),
    )
    .orderBy(asc(s.demoProjects.title));
  if (projects.length === 0) return [];

  const members = await db
    .select({
      projectId: s.demoProjectMembers.projectId,
      userId: s.demoProjectMembers.userId,
      name: s.demoProjectMembers.displayName,
    })
    .from(s.demoProjectMembers)
    .where(
      inArray(
        s.demoProjectMembers.projectId,
        projects.map((p) => p.id),
      ),
    )
    .orderBy(asc(s.demoProjectMembers.createdAt), asc(s.demoProjectMembers.displayName));

  return projects
    .map((project) => ({
      ...project,
      members: members.filter((member) => member.projectId === project.id),
    }))
    .sort((a, b) => placementRank[a.placement] - placementRank[b.placement]);
}

export type PublicProject = Awaited<ReturnType<typeof listProjects>>[number];

const isWinningPlacement = (placement: PublicProject["placement"]) =>
  placement === "winner_1" || placement === "winner_2" || placement === "winner_3";

const profileColumns = {
  id: s.alumniProfiles.id,
  userId: s.alumniProfiles.userId,
  handle: s.alumniProfiles.handle,
  name: s.alumniProfiles.name,
  headline: s.alumniProfiles.headline,
  currentRole: s.alumniProfiles.currentRole,
  currentCompanyOrProject: s.alumniProfiles.currentCompanyOrProject,
  bio: s.alumniProfiles.bio,
  links: s.alumniProfiles.links,
  photoUrl: s.alumniProfiles.photoUrl,
};

type ProfileKey = { id: string; userId: string | null };

/** A profile's cohorts: recorded directly, or earned by graduating with an account. */
async function cohortNamesByProfile(db: Db, profiles: ProfileKey[]) {
  const result = new Map<string, Set<string>>(profiles.map((p) => [p.id, new Set()]));
  if (profiles.length === 0) return result;

  const direct = await db
    .select({ profileId: s.alumniCohorts.alumniProfileId, cohort: s.cohorts.name })
    .from(s.alumniCohorts)
    .innerJoin(s.cohorts, eq(s.cohorts.id, s.alumniCohorts.cohortId))
    .where(
      inArray(
        s.alumniCohorts.alumniProfileId,
        profiles.map((p) => p.id),
      ),
    );
  for (const row of direct) result.get(row.profileId)?.add(row.cohort);

  const userIds = profiles.flatMap((p) => p.userId ?? []);
  if (userIds.length > 0) {
    const graduated = await db
      .select({ userId: s.cohortMembers.userId, cohort: s.cohorts.name })
      .from(s.cohortMembers)
      .innerJoin(s.cohorts, eq(s.cohorts.id, s.cohortMembers.cohortId))
      .where(
        and(inArray(s.cohortMembers.userId, userIds), eq(s.cohortMembers.status, "graduated")),
      );
    for (const row of graduated) {
      const profile = profiles.find((p) => p.userId === row.userId);
      if (profile) result.get(profile.id)?.add(row.cohort);
    }
  }
  return result;
}

export async function listAlumni(db: Db) {
  const profiles = await db
    .select(profileColumns)
    .from(s.alumniProfiles)
    .where(eq(s.alumniProfiles.visible, true))
    .orderBy(asc(s.alumniProfiles.name));
  const [cohorts, winners] = await Promise.all([
    cohortNamesByProfile(db, profiles),
    listProjects(db, { winnersOnly: true }),
  ]);
  const winnerIds = new Set(
    winners
      .filter((p) => isWinningPlacement(p.placement))
      .flatMap((p) => p.members.map((m) => m.userId)),
  );

  return profiles.map(({ id, userId, ...profile }) => ({
    handle: profile.handle,
    name: profile.name,
    headline: profile.headline,
    photoUrl: profile.photoUrl,
    cohorts: [...(cohorts.get(id) ?? [])],
    isWinner: userId !== null && winnerIds.has(userId),
  }));
}

export async function getAlumnus(db: Db, handle: string) {
  const [profile] = await db
    .select(profileColumns)
    .from(s.alumniProfiles)
    .where(and(eq(s.alumniProfiles.handle, handle), eq(s.alumniProfiles.visible, true)));
  if (!profile) return null;

  const { id, userId, ...details } = profile;
  const cohorts = await cohortNamesByProfile(db, [profile]);
  const projects = userId
    ? (await listProjects(db)).filter((p) => p.members.some((m) => m.userId === userId))
    : [];
  const badges = userId
    ? await db
        .selectDistinct({ name: s.badges.name, description: s.badges.description })
        .from(s.userBadges)
        .innerJoin(s.badges, eq(s.badges.id, s.userBadges.badgeId))
        .where(eq(s.userBadges.userId, userId))
    : [];

  return { ...details, cohorts: [...(cohorts.get(id) ?? [])], projects, badges };
}

export function listFaqs(db: Db) {
  return db
    .select({ id: s.faqs.id, question: s.faqs.question, answer: s.faqs.answer })
    .from(s.faqs)
    .where(eq(s.faqs.published, true))
    .orderBy(asc(s.faqs.order));
}
