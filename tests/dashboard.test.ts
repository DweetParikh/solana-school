/** SPEC §5.3, §6.7–§6.11 and §14 phase 10: progress, points, materials and alumni. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { saveRecord } from "../lib/admin/content";
import { sniffMaterial } from "../lib/admin/image-type";
import { projects } from "../lib/admin/resources/people";
import { grantStaff, revokeStaff, listStaff } from "../lib/admin/staff";
import { resolveSignIn } from "../lib/auth/accounts";
import { identityFromOAuth, identityFromWallet } from "../lib/auth/identity";
import {
  CommunityError,
  leaveProject,
  myProfile,
  myProject,
  myReviews,
  saveProfile,
  saveProject,
  saveReview,
} from "../lib/community/community";
import { GraduationError, setGraduated } from "../lib/coursework/graduation";
import {
  addMaterial,
  deleteMaterial,
  getArchiveSession,
  listArchive,
  resolveDownload,
  setMaterialPublished,
} from "../lib/coursework/materials";
import { studentPlaces } from "../lib/coursework/places";
import { classProgress, myProgress } from "../lib/coursework/progress";
import { getAlumnus, listApprovedReviews, listProjects } from "../lib/db/queries/public";
import * as s from "../lib/db/schema";
import { listStaffLinks, parseCalLink, saveCalLink } from "../lib/office-hours";
import { ANONYMOUS, leaderboard, setLeaderboardOptOut } from "../lib/rewards/leaderboard";
import { ATTENDANCE_POINTS } from "../lib/rewards/points";
import { checkIn } from "../lib/schedule/access";
import { markAttendance } from "../lib/schedule/attendance";

// Lets the server-only upload module load under test.
vi.mock("server-only", () => ({}));

const client = new PGlite();
const db = drizzle(client, { schema: s });
const start = new Date("2027-01-11T15:00:00Z");
const day = (n: number) => new Date(start.getTime() + n * 86_400_000);
/** After the third session has finished, before Demo Day. */
const midway = day(2.5);
const MEET = "https://meet.google.com/secret-abc-xyz";

let cohortId: string;
let otherCohortId: string;
let sessionIds: string[];
let ada: string;
let bo: string;
let cy: string;
let outsider: string;
let mentor: string;

async function user(login: string, name = login) {
  const result = await resolveSignIn(
    db,
    identityFromOAuth("github", `id-${login}`, { login }),
    null,
  );
  if ("error" in result) throw new Error(result.error);
  await db.update(s.users).set({ name }).where(eq(s.users.id, result.userId));
  return result.userId;
}

const linkWallet = async (userId: string) => {
  const result = await resolveSignIn(db, identityFromWallet(`wallet-${userId}`), userId);
  if ("error" in result) throw new Error(result.error);
};

const cohort = (slug: string) => ({
  slug,
  name: slug,
  season: "winter" as const,
  year: 2027,
  theme: { season: "winter" as const },
  hero: { tag: "t", headline: "h" },
});

async function assignment(slug: string, values: Partial<typeof s.assignments.$inferInsert> = {}) {
  const [row] = await db
    .insert(s.assignments)
    .values({ cohortId, slug, title: slug, published: true, required: true, ...values })
    .returning();
  return row!.id;
}

async function submission(assignmentId: string, userId: string, status: "approved" | "closed") {
  await db.insert(s.submissions).values({
    assignmentId,
    userId,
    status,
    repoFullName: `school/${assignmentId}`,
    prNumber: Math.floor(Math.random() * 1_000_000),
    prUrl: "https://github.com/school/x/pull/1",
    prTitle: "Work",
    prAuthor: "someone",
    headSha: "sha",
    prUpdatedAt: start,
  });
}

const mark = (session: number, userId: string, status: "present" | "absent" | "excused" | null) =>
  markAttendance(db, sessionIds[session]!, [{ userId, status }], mentor);

const graduate = (userId: string, graduated = true) =>
  setGraduated(db, { cohortId, userId, graduated, actorId: mentor });

const progressOf = async (userId: string, now = midway) =>
  (await myProgress(db, userId, now))[0]!.progress;

const item = async (userId: string, key: string, now = midway) =>
  (await progressOf(userId, now)).items.find((entry) => entry.key === key)!;

beforeAll(() => migrate(db, { migrationsFolder: "drizzle" }), 60_000);
beforeEach(async () => {
  for (const table of [s.auditLog, s.reviews, s.alumniProfiles, s.users, s.cohorts]) {
    await db.delete(table);
  }
  await db.delete(s.staffAllowlist);
  const cohorts = await db
    .insert(s.cohorts)
    .values([cohort("winter"), cohort("other")])
    .returning();
  cohortId = cohorts[0]!.id;
  otherCohortId = cohorts[1]!.id;
  // Three ordinary sessions, then Demo Day.
  const sessions = await db
    .insert(s.classSessions)
    .values(
      [0, 1, 2, 3].map((n) => ({
        cohortId,
        week: n + 1,
        title: `Session ${n + 1}`,
        startsAt: day(n),
        durationMin: 90,
        meetUrl: MEET,
        isDemoDay: n === 3,
      })),
    )
    .returning();
  sessionIds = sessions.map((row) => row.id);

  ada = await user("ada", "Ada");
  bo = await user("bo", "Bo");
  cy = await user("cy", "Cy");
  outsider = await user("outsider");
  mentor = await user("lead", "Lead");
  await grantStaff(db, { kind: "github", value: "lead" }, "mentor", null);
  await db
    .insert(s.cohortMembers)
    .values([ada, bo, cy].map((userId) => ({ cohortId, userId, role: "student" as const })));
});
afterAll(() => client.close());

describe("the certificate checklist", () => {
  it("starts with nothing done", async () => {
    const progress = await progressOf(ada, day(-1));
    expect(progress.items.map((entry) => [entry.key, entry.done, entry.detail])).toEqual([
      ["assignments", false, "None published yet"],
      ["attendance", false, "No finished sessions yet"],
      ["demo_day", false, "Not attended yet"],
      ["wallet", false, "Link one in Accounts"],
    ]);
    expect(progress.eligible).toBe(false);
  });

  it("counts only published, required assignments that are approved", async () => {
    const first = await assignment("one");
    const second = await assignment("two");
    await assignment("optional", { required: false });
    await assignment("draft", { published: false });
    await submission(first, ada, "approved");
    await submission(second, ada, "closed");
    // Someone else's approval doesn't count.
    await submission(second, bo, "approved");
    expect(await item(ada, "assignments")).toMatchObject({ done: false, detail: "1 of 2" });
    await db.delete(s.submissions);
    await submission(first, ada, "approved");
    await submission(second, ada, "approved");
    expect(await item(ada, "assignments")).toMatchObject({ done: true, detail: "2 of 2" });
  });

  it("works out attendance over finished sessions against the class's threshold", async () => {
    await mark(0, ada, "present");
    await mark(1, ada, "present");
    expect(await item(ada, "attendance")).toMatchObject({
      done: false,
      detail: "66% so far (2 of 3)",
    });
    await mark(2, ada, "excused");
    expect(await item(ada, "attendance")).toMatchObject({
      done: true,
      detail: "100% so far (2 of 2)",
    });
    // After the last session, the missed Demo Day counts.
    expect(await item(ada, "attendance", day(10))).toMatchObject({
      done: false,
      detail: "66% (2 of 3)",
    });
    await db.update(s.cohorts).set({ attendanceThreshold: 60 }).where(eq(s.cohorts.id, cohortId));
    expect((await item(ada, "attendance", day(10))).done).toBe(true);
  });

  it("is eligible only with all four", async () => {
    const only = await assignment("one");
    await submission(only, ada, "approved");
    for (const session of [0, 1, 2, 3]) await mark(session, ada, "present");
    expect((await progressOf(ada, day(10))).eligible).toBe(false);
    await linkWallet(ada);
    expect((await progressOf(ada, day(10))).eligible).toBe(true);
    await mark(3, ada, "absent");
    const progress = await progressOf(ada, day(10));
    expect(progress.eligible).toBe(false);
    expect(progress.items.find((entry) => entry.key === "demo_day")!.done).toBe(false);
  });

  it("shows staff exactly what the student sees", async () => {
    await submission(await assignment("one"), bo, "approved");
    await mark(0, bo, "present");
    await linkWallet(bo);
    const table = (await classProgress(db, cohortId, midway))!;
    expect(table.students.map((row) => row.name)).toEqual(["Ada", "Bo", "Cy"]);
    for (const row of table.students) {
      expect(row.progress).toEqual(await progressOf(row.userId));
    }
  });

  it("covers only classes the person is a student of", async () => {
    await db.insert(s.cohortMembers).values({ cohortId: otherCohortId, userId: ada, role: "ta" });
    expect((await myProgress(db, ada, midway)).map((e) => e.place.slug)).toEqual(["winter"]);
    await db
      .update(s.cohortMembers)
      .set({ status: "dropped" })
      .where(eq(s.cohortMembers.userId, ada));
    expect(await myProgress(db, ada, midway)).toEqual([]);
    expect(await myProgress(db, outsider, midway)).toEqual([]);
  });
});

describe("graduating", () => {
  it("makes a student an alumnus, can be undone, and is recorded", async () => {
    await graduate(ada);
    expect((await studentPlaces(db, ada))[0]!.status).toBe("graduated");
    await expect(graduate(ada)).rejects.toThrow("already graduated");
    await graduate(ada, false);
    expect((await studentPlaces(db, ada))[0]!.status).toBe("active");
    const actions = (await db.select().from(s.auditLog)).map((row) => row.action);
    expect(actions).toEqual(expect.arrayContaining(["student.graduate", "student.ungraduate"]));
  });

  it("is only for students of the class", async () => {
    await expect(graduate(outsider)).rejects.toThrow(GraduationError);
  });
});

describe("points", () => {
  const total = async (userId: string) =>
    (await db.select().from(s.pointsLedger).where(eq(s.pointsLedger.userId, userId))).reduce(
      (sum, row) => sum + row.amount,
      0,
    );

  it("are earned once by checking in", async () => {
    const options = { userId: ada, sessionId: sessionIds[0]!, now: start };
    await checkIn(db, options);
    await checkIn(db, options);
    expect(await total(ada)).toBe(ATTENDANCE_POINTS);
  });

  it("follow the mark staff give", async () => {
    await mark(0, ada, "present");
    await mark(0, ada, "present");
    expect(await total(ada)).toBe(ATTENDANCE_POINTS);
    for (const status of ["absent", "excused", null] as const) {
      await mark(0, ada, "present");
      await mark(0, ada, status);
      expect(await total(ada)).toBe(0);
    }
  });

  it("are given for attendance recorded before they existed", async () => {
    await db.insert(s.attendance).values([
      { sessionId: sessionIds[0]!, userId: ada, status: "present", method: "self" },
      { sessionId: sessionIds[1]!, userId: ada, status: "absent", method: "ta" },
    ]);
    const migration = readFileSync(
      path.join("drizzle", "0005_backfill_attendance_points.sql"),
      "utf8",
    );
    await db.execute(sql.raw(migration));
    await db.execute(sql.raw(migration));
    expect(await total(ada)).toBe(ATTENDANCE_POINTS);
  });
});

describe("the leaderboard", () => {
  const give = (userId: string, amount: number, refId = userId) =>
    db
      .insert(s.pointsLedger)
      .values({ userId, cohortId, amount, reason: "r", refType: "test", refId });

  it("ranks students by points, sharing ranks for ties", async () => {
    await give(bo, 30);
    await give(ada, 10);
    await give(cy, 10);
    const rows = (await leaderboard(db, ada, cohortId))!;
    expect(rows.map((row) => [row.rank, row.name, row.points])).toEqual([
      [1, "Bo", 30],
      [2, "Ada", 10],
      [2, "Cy", 10],
    ]);
  });

  it("never sends a hidden student's name or badges to anyone else", async () => {
    await give(bo, 30);
    const [badge] = await db
      .insert(s.badges)
      .values({ slug: `b-${Date.now()}`, name: "Rare badge" })
      .returning();
    await db.insert(s.userBadges).values({ badgeId: badge!.id, userId: bo, cohortId });
    await setLeaderboardOptOut(db, bo, true);

    const seenByAda = (await leaderboard(db, ada, cohortId))!;
    expect(seenByAda[0]).toMatchObject({ name: ANONYMOUS, points: 30, badges: [] });
    const sent = JSON.stringify(seenByAda);
    for (const secret of ["Bo", "Rare badge", bo]) expect(sent).not.toContain(`"${secret}"`);

    expect((await leaderboard(db, bo, cohortId))![0]).toMatchObject({
      name: "Bo",
      isMe: true,
      badges: ["Rare badge"],
    });
    await db.delete(s.badges).where(eq(s.badges.id, badge!.id));
  });

  it("is closed to people who aren't students of the class", async () => {
    expect(await leaderboard(db, outsider, cohortId)).toBeNull();
    expect(await leaderboard(db, ada, otherCohortId)).toBeNull();
  });
});

describe("session materials", () => {
  const add = (values: Record<string, unknown> = {}, storagePath: string | null = null) =>
    addMaterial(
      db,
      sessionIds[0]!,
      {
        kind: "slides",
        title: "Slides",
        url: "https://example.com/slides",
        published: true,
        ...values,
      },
      storagePath,
      mentor,
    );
  const idOf = async (title: string) =>
    (await db.select().from(s.sessionMaterials)).find((row) => row.title === title)!.id;

  it("need exactly one of a web link or a file", async () => {
    await expect(add({ url: "" })).rejects.toThrow("either a link or a file");
    await expect(add({}, "materials/x.pdf")).rejects.toThrow("either a link or a file");
    await expect(add({ url: "javascript:alert(1)" })).rejects.toThrow("http");
    await expect(add({ kind: "link", url: "" }, "materials/x.pdf")).rejects.toThrow("address");
    await expect(add({ kind: "file" })).rejects.toThrow("file to upload");
    await add({ kind: "file", url: "" }, "materials/x.pdf");
  });

  it("show class members published ones, without the Meet link or storage path", async () => {
    await add();
    await add({ title: "Secret draft", published: false });
    await add({ title: "Handout", url: "" }, "materials/handout.pdf");
    const seen = (await getArchiveSession(db, ada, sessionIds[0]!))!;
    expect(seen.materials.map((m) => [m.title, m.isFile]).sort()).toEqual([
      ["Handout", true],
      ["Slides", false],
    ]);
    const archive = await listArchive(db, ada);
    expect(archive.find((row) => row.id === sessionIds[0])!.materialCount).toBe(2);
    const sent = JSON.stringify([seen, archive]);
    expect(sent).not.toContain("meet.google.com");
    expect(sent).not.toContain("materials/handout.pdf");
  });

  it("are closed to outsiders and removed students", async () => {
    await add({ title: "Handout", url: "" }, "materials/handout.pdf");
    const materialId = await idOf("Handout");
    const download = (userId: string, verifiedStaff = false) =>
      resolveDownload(db, { userId, materialId, verifiedStaff });

    expect(await download(ada)).toMatchObject({ storagePath: "materials/handout.pdf" });
    expect(await download(outsider)).toBeNull();
    expect(await getArchiveSession(db, outsider, sessionIds[0]!)).toBeNull();
    expect(await listArchive(db, outsider)).toEqual([]);
    expect(await download(outsider, true)).not.toBeNull();

    await setMaterialPublished(db, materialId, false, mentor);
    expect(await download(ada)).toBeNull();
    expect(await download(mentor, true)).not.toBeNull();

    await setMaterialPublished(db, materialId, true, mentor);
    await db
      .update(s.cohortMembers)
      .set({ status: "dropped" })
      .where(eq(s.cohortMembers.userId, ada));
    expect(await download(ada)).toBeNull();
    expect(await deleteMaterial(db, materialId, mentor)).toBe("materials/handout.pdf");
  });

  it("accepts documents by their contents, not their name", () => {
    const pdf = new TextEncoder().encode("%PDF-1.7");
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0]);
    expect(sniffMaterial(pdf, "x.exe")?.extension).toBe("pdf");
    expect(sniffMaterial(zip, "deck.PPTX")?.extension).toBe("pptx");
    expect(sniffMaterial(zip, "code.constructor")?.extension).toBe("zip");
    for (const bad of ["<html>", "<svg onload=1>", "MZ\u0090"]) {
      expect(sniffMaterial(new TextEncoder().encode(bad), "slides.pdf")).toBeNull();
    }
  });
});

describe("reviews", () => {
  const review = (userId: string, body = "I shipped my first program in this class.") =>
    saveReview(db, userId, cohortId, { authorName: "Ada L", body });

  it("are only for graduates of that class", async () => {
    await expect(review(ada)).rejects.toThrow("Only graduates");
    await graduate(ada);
    await expect(
      saveReview(db, ada, otherCohortId, { authorName: "A", body: "x".repeat(30) }),
    ).rejects.toThrow("Only graduates");
    await expect(review(ada, "too short")).rejects.toThrow(CommunityError);
  });

  it("wait for moderation, one per class, and again after an edit", async () => {
    await graduate(ada);
    expect(await review(ada)).toBe("submitted");
    expect(await listApprovedReviews(db)).toEqual([]);

    await db.update(s.reviews).set({ status: "approved", featured: true });
    expect(await review(ada)).toBe("unchanged");
    expect(await listApprovedReviews(db)).toHaveLength(1);

    await review(ada, "Changed my mind about what to say here.");
    expect(await listApprovedReviews(db)).toEqual([]);
    const [row] = await db.select().from(s.reviews);
    expect(row).toMatchObject({
      status: "pending",
      featured: false,
      authorSubtitle: "Winter 2027",
    });
    expect(await myReviews(db, ada)).toHaveLength(1);
    expect(await myReviews(db, bo)).toEqual([]);
  });
});

describe("alumni profiles", () => {
  const profile = (values: Record<string, unknown> = {}) => ({
    name: "Ada",
    handle: "ada",
    headline: "Building",
    currentRole: null,
    currentCompanyOrProject: null,
    bio: "",
    links: ["GitHub | https://github.com/ada"],
    visible: true,
    ...values,
  });

  it("open on graduation, and are public only when visible", async () => {
    await expect(saveProfile(db, ada, profile())).rejects.toThrow("once you graduate");
    await graduate(ada);
    await saveProfile(db, ada, profile({ visible: false }));
    expect(await getAlumnus(db, "ada")).toBeNull();
    await saveProfile(db, ada, profile());
    expect(await getAlumnus(db, "ada")).toMatchObject({
      headline: "Building",
      cohorts: ["winter"],
    });
    expect(await db.select().from(s.alumniProfiles)).toHaveLength(1);
  });

  it("can't take another person's address or use unsafe links", async () => {
    await graduate(ada);
    await graduate(bo);
    await saveProfile(db, ada, profile());
    await expect(saveProfile(db, bo, profile())).rejects.toMatchObject({
      errors: { handle: expect.any(String) },
    });
    await expect(
      saveProfile(db, bo, profile({ handle: "bo", links: ["Bad | javascript:alert(1)"] })),
    ).rejects.toThrow(CommunityError);
    expect(await myProfile(db, bo)).toBeNull();
  });
});

describe("Demo Day projects", () => {
  const project = (values: Record<string, unknown> = {}) => ({
    title: "Vault",
    tagline: "A vault",
    description: "It keeps things.",
    videoUrl: "https://youtu.be/abc",
    githubUrl: "https://github.com/ada/vault",
    liveUrl: null,
    teammateIds: [],
    ...values,
  });
  const save = (
    userId: string,
    values: Record<string, unknown> = {},
    intent: "draft" | "submit" = "submit",
  ) => saveProject(db, userId, cohortId, project(values), intent);

  it("are shared by a team, one per person in a class", async () => {
    await save(ada, { teammateIds: [bo] });
    const mine = (await myProject(db, bo, cohortId))!;
    expect(mine.members.map((m) => m.displayName)).toEqual(["Ada", "Bo"]);
    await save(bo, { title: "Vault 2", teammateIds: [ada] });
    await expect(save(cy, { teammateIds: [bo] })).rejects.toThrow("already on another project");
    expect(await db.select().from(s.demoProjects)).toHaveLength(1);
  });

  it("stay private until staff publish them, then are locked", async () => {
    await save(ada, {}, "draft");
    expect(await save(ada)).toBe("submitted");
    expect(await listProjects(db)).toEqual([]);
    await db.update(s.demoProjects).set({ status: "published", placement: "winner_1" });
    await expect(save(ada, { title: "Changed" })).rejects.toThrow("published");
    await expect(leaveProject(db, ada, cohortId)).rejects.toThrow("published");
    expect(await listProjects(db)).toMatchObject([{ title: "Vault", placement: "winner_1" }]);
  });

  it("never let a student set a placement", async () => {
    await save(ada, { placement: "winner_1", colosseum: true, status: "published" });
    expect((await db.select().from(s.demoProjects))[0]).toMatchObject({
      status: "submitted",
      placement: "none",
      colosseum: false,
    });
  });

  it("only take classmates, and only from students", async () => {
    await expect(save(ada, { teammateIds: [outsider] })).rejects.toThrow("from your class");
    await expect(save(outsider)).rejects.toThrow("Only students");
  });

  it("check links, and what's needed to submit", async () => {
    for (const bad of [
      { videoUrl: "https://evil.example/video" },
      { githubUrl: "https://github.com.evil.example/x" },
      { liveUrl: "javascript:alert(1)" },
    ]) {
      await expect(save(ada, bad)).rejects.toThrow(CommunityError);
    }
    await expect(save(ada, { githubUrl: null })).rejects.toMatchObject({
      errors: { githubUrl: expect.any(String) },
    });
    expect(await save(ada, { githubUrl: null }, "draft")).toBe("draft");
  });

  it("let someone leave a team, but not empty it", async () => {
    await save(ada, { teammateIds: [bo] });
    await leaveProject(db, bo, cohortId);
    expect(await myProject(db, bo, cohortId)).toBeNull();
    await expect(leaveProject(db, ada, cohortId)).rejects.toThrow("only one");
  });

  it("keep namesakes' own accounts when staff publish", async () => {
    await db.update(s.users).set({ name: "Sam" }).where(eq(s.users.id, ada));
    await db.update(s.users).set({ name: "Sam" }).where(eq(s.users.id, bo));
    await save(ada, { teammateIds: [bo] });
    const { id } = (await myProject(db, ada, cohortId))!;
    const values = (await projects.load(db, id))!;
    const result = await saveRecord(db, projects, id, { ...values, status: "published" }, mentor);
    expect(result.ok).toBe(true);
    const members = await db.select().from(s.demoProjectMembers);
    expect(members.map((m) => m.userId).sort()).toEqual([ada, bo].sort());
  });

  it("keep teammates that staff added by name", async () => {
    await save(ada);
    const mine = (await myProject(db, ada, cohortId))!;
    await db
      .insert(s.demoProjectMembers)
      .values({ projectId: mine.id, displayName: "Guest builder" });
    await save(ada);
    expect((await myProject(db, ada, cohortId))!.members.map((m) => m.displayName)).toContain(
      "Guest builder",
    );
  });
});

describe("office hours", () => {
  it("accepts only cal.com booking paths", () => {
    expect(parseCalLink(" https://cal.com/lead/30min/ ")).toBe("lead/30min");
    expect(parseCalLink("lead")).toBe("lead");
    for (const bad of [
      "https://evil.example/lead",
      "lead/../admin",
      "lead?x=1",
      'lead"><script>',
      "https://cal.com.evil.example/lead",
      "//evil.example",
    ]) {
      expect(parseCalLink(bad), bad).toBeNull();
    }
  });

  it("lists current staff only, and only staff can have a link", async () => {
    await expect(saveCalLink(db, ada, "ada/30min", mentor)).rejects.toThrow("isn't staff");
    const helper = await user("helper", "Helper");
    await grantStaff(db, { kind: "github", value: "helper" }, "ta", mentor);
    await saveCalLink(db, helper, "https://cal.com/helper/30min", helper);
    expect(await listStaffLinks(db)).toEqual(
      expect.arrayContaining([
        { userId: helper, name: "Helper", role: "ta", calLink: "helper/30min" },
      ]),
    );
    const entry = (await listStaff(db)).find((e) => e.identity.value === "helper")!;
    await revokeStaff(db, entry.id, mentor);
    expect((await listStaffLinks(db)).map((p) => p.userId)).toEqual([mentor]);
  });
});

describe("material file storage", () => {
  type Files = typeof import("../lib/admin/material-files");
  let files: Files;
  const requests: string[] = [];
  let isPublic = false;

  beforeAll(async () => {
    vi.stubEnv("SUPABASE_URL", "https://project.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-key");
    // No network: every request is answered here.
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      requests.push(`${init.method ?? "GET"} ${url.replace("https://project.supabase.co", "")}`);
      if (url.includes("/bucket/")) return Response.json({ public: isPublic });
      if (url.includes("/object/sign/")) {
        return Response.json({ signedURL: "/object/sign/materials/a.pdf?token=t" });
      }
      return Response.json({});
    });
    vi.resetModules();
    files = await import("../lib/admin/material-files");
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const pdf = () => new File([new TextEncoder().encode("%PDF-1.7")], "deck.pdf");

  it("refuses to upload into a public bucket", async () => {
    isPublic = true;
    requests.length = 0;
    await expect(files.uploadMaterialFile(pdf())).rejects.toThrow("private");
    expect(requests).toEqual(["GET /storage/v1/bucket/materials"]);
  });

  it("uploads to the private bucket and makes expiring download links", async () => {
    isPublic = false;
    const stored = await files.uploadMaterialFile(pdf());
    expect(stored).toMatch(/^materials\/[0-9a-f-]{36}\.pdf$/);
    const url = new URL((await files.signedMaterialUrl(stored, 'Week 1: "Vaults"'))!);
    expect(url.pathname).toBe("/storage/v1/object/sign/materials/a.pdf");
    expect(url.searchParams.get("token")).toBe("t");
    expect(url.searchParams.get("download")).toBe("Week 1 Vaults.pdf");
  });
});
