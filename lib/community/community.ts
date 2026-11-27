/**
 * What alumni and students publish about themselves: reviews (SPEC §6.10), their alumni
 * profile (§6.9) and their Demo Day project (§6.8). Every function takes the signed-in
 * user's id and checks their place itself; nothing about whose record it is comes from
 * the browser.
 */
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { audit } from "../admin/audit";
import { linkLines, nullableText, required, slug, text } from "../admin/resource";
import { graduatedPlaces, seasonLine, studentPlaces } from "../coursework/places";
import type { Db } from "../db/queries/public";
import * as s from "../db/schema";

export class CommunityError extends Error {
  constructor(
    message: string,
    readonly errors: Record<string, string> = {},
  ) {
    super(message);
  }
}

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) errors[String(issue.path[0] ?? "")] ??= issue.message;
  throw new CommunityError("Please fix the highlighted fields.", errors);
}

const isUniqueViolation = (error: unknown): boolean => {
  const { code, cause } = (error ?? {}) as { code?: string; cause?: unknown };
  return code === "23505" || (cause !== undefined && isUniqueViolation(cause));
};

// Reviews

export const reviewInput = z.object({
  authorName: required(100),
  body: z
    .string("Write your review")
    .min(20, "Write at least 20 characters")
    .max(1000, "Keep it under 1000 characters"),
});

export function myReviews(db: Db, userId: string) {
  return db
    .select({
      cohortId: s.reviews.cohortId,
      authorName: s.reviews.authorName,
      body: s.reviews.body,
      status: s.reviews.status,
    })
    .from(s.reviews)
    .where(eq(s.reviews.userId, userId));
}

/**
 * Creates or edits the one review per class. Anything new or changed goes (back) to
 * moderation, so nothing unread appears on the public wall.
 */
export async function saveReview(db: Db, userId: string, cohortId: string, input: unknown) {
  const review = parse(reviewInput, input);
  return db.transaction(async (tx) => {
    const place = graduatedPlaces(await studentPlaces(tx, userId)).find(
      (item) => item.cohortId === cohortId,
    );
    if (!place) throw new CommunityError("Only graduates of this class can review it.");

    const [current] = await tx
      .select()
      .from(s.reviews)
      .where(and(eq(s.reviews.userId, userId), eq(s.reviews.cohortId, cohortId)))
      .for("update");
    if (current && current.body === review.body && current.authorName === review.authorName) {
      return "unchanged" as const;
    }
    const values = {
      ...review,
      authorSubtitle: seasonLine(place),
      status: "pending" as const,
      featured: false,
    };
    await tx
      .insert(s.reviews)
      .values({ userId, cohortId, ...values })
      .onConflictDoUpdate({ target: [s.reviews.userId, s.reviews.cohortId], set: values });
    await audit(tx, {
      actorId: userId,
      action: current ? "review.edit" : "review.submit",
      entityType: "cohort",
      entityId: cohortId,
    });
    return "submitted" as const;
  });
}

// Alumni profile

export const profileInput = z.object({
  name: required(100),
  handle: slug,
  headline: text(200),
  currentRole: nullableText(120),
  currentCompanyOrProject: nullableText(120),
  bio: text(5000),
  links: linkLines.refine((links) => links.length <= 10, "Use 10 links or fewer"),
  visible: z.boolean(),
});

export async function myProfile(db: Db, userId: string) {
  const [row] = await db.select().from(s.alumniProfiles).where(eq(s.alumniProfiles.userId, userId));
  return row ?? null;
}

/** The photo and class list are left to staff. */
export async function saveProfile(db: Db, userId: string, input: unknown) {
  if (graduatedPlaces(await studentPlaces(db, userId)).length === 0) {
    throw new CommunityError("Alumni profiles open once you graduate.");
  }
  const profile = parse(profileInput, input);
  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(s.alumniProfiles)
        .values({ userId, ...profile })
        .onConflictDoUpdate({ target: s.alumniProfiles.userId, set: profile });
      await audit(tx, {
        actorId: userId,
        action: "profile.save",
        entityType: "alumni_profile",
        entityId: profile.handle,
        diff: { visible: profile.visible },
      });
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const message = "Someone else has that web address.";
    throw new CommunityError(message, { handle: message });
  }
}

// Demo Day project

const VIDEO_HOSTS = ["youtube.com", "www.youtube.com", "youtu.be", "loom.com", "www.loom.com"];

const webLink = (allowed?: string[], message = "Enter a full https:// link") =>
  z
    .string()
    .max(500)
    .nullable()
    .refine((value) => {
      if (value === null) return true;
      try {
        const url = new URL(value);
        return url.protocol === "https:" && (!allowed || allowed.includes(url.hostname));
      } catch {
        return false;
      }
    }, message);

export const projectInput = z.object({
  title: required(120),
  tagline: text(200),
  description: text(10_000),
  videoUrl: webLink(VIDEO_HOSTS, "Use a YouTube or Loom link"),
  githubUrl: webLink(["github.com"], "Use a https://github.com/ link"),
  liveUrl: webLink(),
  teammateIds: z.array(z.uuid()).max(9, "A team can have up to 10 people"),
});

const members = (db: Db, projectId: string) =>
  db
    .select()
    .from(s.demoProjectMembers)
    .where(eq(s.demoProjectMembers.projectId, projectId))
    .orderBy(asc(s.demoProjectMembers.createdAt), asc(s.demoProjectMembers.displayName));

/** Which of these people already belong to a project in this class, and which one. */
function projectsOf(db: Db, cohortId: string, userIds: string[]) {
  return db
    .select({ userId: s.demoProjectMembers.userId, projectId: s.demoProjects.id })
    .from(s.demoProjectMembers)
    .innerJoin(s.demoProjects, eq(s.demoProjects.id, s.demoProjectMembers.projectId))
    .where(
      and(eq(s.demoProjects.cohortId, cohortId), inArray(s.demoProjectMembers.userId, userIds)),
    );
}

export async function myProject(db: Db, userId: string, cohortId: string) {
  const [mine] = await projectsOf(db, cohortId, [userId]);
  if (!mine) return null;
  const [project] = await db
    .select()
    .from(s.demoProjects)
    .where(eq(s.demoProjects.id, mine.projectId));
  return { ...project!, members: await members(db, mine.projectId) };
}

/** Other students of the class, who can be added to a team. */
export function classmates(db: Db, userId: string, cohortId: string) {
  return db
    .select({ userId: s.users.id, name: s.users.name })
    .from(s.cohortMembers)
    .innerJoin(s.users, eq(s.users.id, s.cohortMembers.userId))
    .where(
      and(
        eq(s.cohortMembers.cohortId, cohortId),
        eq(s.cohortMembers.role, "student"),
        ne(s.cohortMembers.status, "dropped"),
        ne(s.cohortMembers.userId, userId),
      ),
    )
    .orderBy(asc(s.users.name), asc(s.users.id));
}

/** Locks the class, so two teammates saving at once can't create two projects. */
async function lockStudentClass(db: Db, userId: string, cohortId: string) {
  await db
    .select({ id: s.cohorts.id })
    .from(s.cohorts)
    .where(eq(s.cohorts.id, cohortId))
    .for("update");
  const places = await studentPlaces(db, userId);
  if (!places.some((place) => place.cohortId === cohortId)) {
    throw new CommunityError("Only students of this class can submit a project.");
  }
}

const PUBLISHED = "Your project is published. Ask a mentor if it needs changing.";

/**
 * Saves a draft or submits it for staff to publish. A published project is public and
 * curated, so students can't change it. Placement is never theirs to set.
 */
export async function saveProject(
  db: Db,
  userId: string,
  cohortId: string,
  input: unknown,
  intent: "draft" | "submit",
) {
  const { teammateIds, ...fields } = parse(projectInput, input);
  if (intent === "submit") {
    const errors: Record<string, string> = {};
    if (!fields.tagline) errors.tagline = "Add a one-line summary before submitting";
    if (!fields.description) errors.description = "Describe it before submitting";
    if (!fields.githubUrl) errors.githubUrl = "Link the code before submitting";
    if (Object.keys(errors).length > 0) {
      throw new CommunityError("A few things are needed before you submit.", errors);
    }
  }

  return db.transaction(async (tx) => {
    await lockStudentClass(tx, userId, cohortId);
    const current = await myProject(tx, userId, cohortId);
    if (current?.status === "published") throw new CommunityError(PUBLISHED);

    const team = [...new Set(teammateIds.filter((id) => id !== userId))];
    const eligible = await classmates(tx, userId, cohortId);
    const taken = team.length ? await projectsOf(tx, cohortId, team) : [];
    if (team.some((id) => !eligible.some((mate) => mate.userId === id))) {
      throw new CommunityError("Choose teammates from your class.");
    }
    if (taken.some((other) => other.projectId !== current?.id)) {
      const message = "Someone you picked is already on another project.";
      throw new CommunityError(message, { teammateIds: message });
    }

    const status = intent === "submit" ? ("submitted" as const) : ("draft" as const);
    let projectId = current?.id;
    if (projectId) {
      await tx
        .update(s.demoProjects)
        .set({ ...fields, status })
        .where(eq(s.demoProjects.id, projectId));
    } else {
      const [row] = await tx
        .insert(s.demoProjects)
        .values({ ...fields, status, cohortId })
        .returning({ id: s.demoProjects.id });
      projectId = row!.id;
    }

    const names = await tx
      .select({ id: s.users.id, name: s.users.name })
      .from(s.users)
      .where(inArray(s.users.id, [userId, ...team]));
    const nameOf = (id: string) => names.find((n) => n.id === id)?.name || "Unnamed builder";
    const existing = current?.members ?? [];
    // Whoever saves is always on the team.
    const wanted = new Set([userId, ...team]);
    // People staff added by name only have no account, and are left alone.
    const leaving = existing.filter((m) => m.userId && !wanted.has(m.userId));
    if (leaving.length > 0) {
      await tx.delete(s.demoProjectMembers).where(
        inArray(
          s.demoProjectMembers.id,
          leaving.map((m) => m.id),
        ),
      );
    }
    const joining = [...wanted].filter((id) => !existing.some((m) => m.userId === id));
    if (joining.length > 0) {
      // Distinct times keep the order people were added.
      const start = Date.now();
      await tx.insert(s.demoProjectMembers).values(
        joining.map((id, i) => ({
          projectId,
          userId: id,
          displayName: nameOf(id),
          createdAt: new Date(start + i),
        })),
      );
    }
    await audit(tx, {
      actorId: userId,
      action: status === "submitted" ? "project.submit" : "project.save",
      entityType: "demo_project",
      entityId: projectId,
    });
    return status;
  });
}

/** For someone added to a team by mistake. The last person on it can't leave. */
export function leaveProject(db: Db, userId: string, cohortId: string) {
  return db.transaction(async (tx) => {
    await lockStudentClass(tx, userId, cohortId);
    const project = await myProject(tx, userId, cohortId);
    if (!project) throw new CommunityError("You're not on a project in this class.");
    if (project.status === "published") throw new CommunityError(PUBLISHED);
    if (project.members.filter((m) => m.userId).length < 2) {
      throw new CommunityError("You're the only one on it. Edit it instead.");
    }
    await tx
      .delete(s.demoProjectMembers)
      .where(
        and(
          eq(s.demoProjectMembers.projectId, project.id),
          eq(s.demoProjectMembers.userId, userId),
        ),
      );
    await audit(tx, {
      actorId: userId,
      action: "project.leave",
      entityType: "demo_project",
      entityId: project.id,
    });
  });
}
