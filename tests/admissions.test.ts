/** SPEC §14 phase 7: the applicant journey, the waitlist and the emails. */
import { render } from "@react-email/render";
import { PGlite } from "@electric-sql/pglite";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  canEdit,
  getMyApplication,
  listMyApplications,
  openCohorts,
  saveApplication,
} from "../lib/admissions/applications";
import type { ApplicationValues } from "../lib/admissions/fields";
import {
  addComment,
  decide,
  getForReview,
  listForReview,
  markUnderReview,
  ReviewError,
} from "../lib/admissions/review";
import { staffPathFrom } from "../lib/admin/path-rules";
import { resolveSignIn } from "../lib/auth/accounts";
import { identityFromOAuth, identityFromWallet } from "../lib/auth/identity";
import { getViewer, hasRole } from "../lib/auth/roles";
import * as s from "../lib/db/schema";
import { deliverEmail, enqueueEmails, pendingEmailIds } from "../lib/email/outbox";
import { chooseSender, type OutgoingEmail, type Sender } from "../lib/email/sender";
import { buildEmail, emailProps } from "../lib/email/templates";
import { createLinkToken, readLinkToken } from "../lib/email/tokens";
import {
  addToWaitlist,
  announcementRecipients,
  confirmWaitlist,
  queueAnnouncement,
  unsubscribeWaitlist,
} from "../lib/waitlist";

const client = new PGlite();
const db = drizzle(client, { schema: s });

const secret = "test-auth-secret-that-is-long-enough!!";
const context = {
  siteUrl: "https://school.test",
  discordUrl: "https://discord.gg/example",
  secret,
};
const now = new Date("2026-11-27T12:00:00Z");
const deadline = new Date("2026-12-15T00:00:00Z");
const afterDeadline = new Date("2026-12-16T00:00:00Z");

let cohortId: string;

beforeAll(() => migrate(db, { migrationsFolder: "drizzle" }), 60_000);
beforeEach(async () => {
  for (const table of [s.emailOutbox, s.auditLog, s.waitlistEmails, s.users, s.cohorts]) {
    await db.delete(table);
  }
  const [cohort] = await db
    .insert(s.cohorts)
    .values({
      slug: "winter",
      name: "Winter Class",
      season: "winter",
      year: 2027,
      status: "applications_open",
      applicationsCloseAt: deadline,
      theme: { season: "winter" },
      hero: { tag: "t", headline: "h" },
    })
    .returning();
  cohortId = cohort!.id;
});
afterAll(() => client.close());

function outbox() {
  const sent: OutgoingEmail[] = [];
  const sender: Sender = { kind: "resend", send: async (email) => void sent.push(email) };
  return { sent, sender };
}

/** Sends everything waiting and returns what went out. */
async function sendAll(at = now) {
  const box = outbox();
  for (const id of await pendingEmailIds(db, 100, at)) {
    await deliverEmail(db, id, box.sender, context, at);
  }
  return box.sent;
}

const linkIn = (email: OutgoingEmail, page: string) => {
  const url = new RegExp(`https://school\\.test/waitlist/${page}\\?token=[\\w.%-]+`).exec(
    email.text,
  )?.[0];
  if (!url) throw new Error(`No ${page} link in the email`);
  return new URL(url).searchParams.get("token")!;
};

async function user(login: string) {
  const result = await resolveSignIn(
    db,
    identityFromOAuth("github", `id-${login}`, { login, name: login }),
    null,
  );
  if ("error" in result) throw new Error(result.error);
  return result.userId;
}

const complete: ApplicationValues = {
  name: "Ada Builder",
  email: "Ada@Example.com",
  xHandle: "@ada",
  country: "India",
  timezone: "Asia/Kolkata",
  experienceLevel: "some",
  solanaExperience: "None yet",
  links: "",
  why: "To learn",
  build: "A vault",
  discordUsername: "ada",
  commitment: true,
};

const save = (
  userId: string,
  intent: "draft" | "submit",
  values: ApplicationValues = complete,
  at = now,
) => saveApplication(db, { userId, cohortId, values, intent, now: at });

async function submitted(login = "ada") {
  const userId = await user(login);
  const result = await save(userId, "submit");
  if (!result.ok) throw new Error(result.message);
  const application = (await getMyApplication(db, userId, cohortId))!;
  return { userId, id: application.id };
}

const member = async (userId: string) =>
  (
    await db
      .select()
      .from(s.cohortMembers)
      .where(and(eq(s.cohortMembers.userId, userId), eq(s.cohortMembers.cohortId, cohortId)))
  )[0];

describe("signed email links", () => {
  const id = "4b3f2a10-0000-4000-8000-000000000000";
  const token = createLinkToken(secret, "waitlist-confirm", id, deadline);

  it("reads back what was signed", () => {
    expect(readLinkToken(secret, "waitlist-confirm", token, now)).toBe(id);
  });

  it("rejects tampering, another purpose, another secret and expiry", () => {
    const read = (value: unknown, purpose = "waitlist-confirm" as const, key = secret, at = now) =>
      readLinkToken(key, purpose, value, at);
    expect(read(token.replace("4b3f", "5b3f"))).toBeNull();
    expect(read(token.replace(/\.\d+\./, ".0."))).toBeNull();
    expect(readLinkToken(secret, "waitlist-unsubscribe", token, now)).toBeNull();
    expect(read(token, "waitlist-confirm", `${secret}x`)).toBeNull();
    expect(read(token, "waitlist-confirm", secret, afterDeadline)).toBeNull();
    expect(read("nonsense")).toBeNull();
    expect(read(undefined)).toBeNull();
  });
});

describe("waitlist", () => {
  const signUp = (email: string, at = now) => addToWaitlist(db, { email, cohortId }, at);

  it("confirms by the emailed link, then announces once, and honours unsubscribe", async () => {
    expect(await signUp("a@example.com")).toHaveLength(1);
    await signUp("unconfirmed@example.com");
    expect(await announcementRecipients(db, cohortId)).toEqual([]);

    const confirmations = await sendAll();
    const mine = confirmations.find((email) => email.to === "a@example.com")!;
    const rowId = readLinkToken(secret, "waitlist-confirm", linkIn(mine, "confirm"), now)!;
    expect(await confirmWaitlist(db, rowId, now)).toBe(true);

    expect(await queueAnnouncement(db, cohortId, now)).toHaveLength(1);
    // Pressing the button again reaches nobody twice.
    expect(await queueAnnouncement(db, cohortId, now)).toEqual([]);

    const [announcement, ...others] = await sendAll();
    expect(others).toEqual([]);
    expect(announcement!.to).toBe("a@example.com");
    expect(announcement!.text).toContain("https://school.test/apply");
    expect(announcement!.headers?.["List-Unsubscribe"]).toContain("/waitlist/unsubscribe");

    const token = linkIn(announcement!, "unsubscribe");
    // Unsubscribe links don't expire.
    const later = new Date("2030-01-01");
    await unsubscribeWaitlist(db, readLinkToken(secret, "waitlist-unsubscribe", token, later)!);
    expect(await announcementRecipients(db, cohortId)).toEqual([]);
  });

  it("limits confirmation emails and sends none once confirmed", async () => {
    const [first] = await signUp("a@example.com");
    expect(first).toBeDefined();
    expect(await signUp("a@example.com")).toEqual([]);
    const nextHour = new Date(now.getTime() + 3_600_000);
    expect(await signUp("a@example.com", nextHour)).toHaveLength(1);

    const [row] = await db.select().from(s.waitlistEmails);
    await confirmWaitlist(db, row!.id, now);
    expect(await signUp("a@example.com", new Date(now.getTime() + 7_200_000))).toEqual([]);
  });

  it("doesn't resubscribe someone just because their address was typed in again", async () => {
    await signUp("a@example.com");
    const [row] = await db.select().from(s.waitlistEmails);
    await confirmWaitlist(db, row!.id, now);
    await unsubscribeWaitlist(db, row!.id, now);

    await signUp("a@example.com", new Date(now.getTime() + 3_600_000));
    expect(await announcementRecipients(db, cohortId)).toEqual([]);
    await confirmWaitlist(db, row!.id, now);
    expect(await announcementRecipients(db, cohortId)).toHaveLength(1);
  });

  it("sends one announcement per address, to this class or to no class in particular", async () => {
    const [other] = await db
      .insert(s.cohorts)
      .values({
        slug: "other",
        name: "Other",
        season: "fall",
        year: 2026,
        theme: { season: "fall" },
        hero: { tag: "t", headline: "h" },
      })
      .returning();
    await db.insert(s.waitlistEmails).values([
      { email: "both@example.com", cohortId, confirmedAt: now },
      { email: "both@example.com", cohortId: null, confirmedAt: now },
      { email: "general@example.com", cohortId: null, confirmedAt: now },
      { email: "elsewhere@example.com", cohortId: other!.id, confirmedAt: now },
    ]);
    const recipients = await announcementRecipients(db, cohortId);
    expect(recipients.map((r) => r.email).sort()).toEqual([
      "both@example.com",
      "general@example.com",
    ]);
  });

  it("drops a queued announcement if the person unsubscribes before it goes", async () => {
    const [row] = await db
      .insert(s.waitlistEmails)
      .values({ email: "a@example.com", cohortId, confirmedAt: now })
      .returning();
    const [id] = await queueAnnouncement(db, cohortId, now);
    await unsubscribeWaitlist(db, row!.id, now);
    const box = outbox();
    expect(await deliverEmail(db, id!, box.sender, context, now)).toBe("cancelled");
    expect(box.sent).toEqual([]);
  });

  it("won't announce a class that isn't open", async () => {
    await expect(queueAnnouncement(db, cohortId, afterDeadline)).rejects.toThrow(/aren't open/);
  });
});

describe("sending email", () => {
  const queue = () =>
    enqueueEmails(db, [
      {
        dedupeKey: "k",
        to: "a@example.com",
        template: "application-received",
        props: { name: "Ada", cohortName: "Winter Class" },
      },
    ]);
  const stored = async () => (await db.select().from(s.emailOutbox))[0]!;

  it("never queues the same reason twice, or sends a sent email again", async () => {
    const [id] = await queue();
    expect(await queue()).toEqual([]);
    const box = outbox();
    expect(await deliverEmail(db, id!, box.sender, context, now)).toBe("sent");
    expect(await deliverEmail(db, id!, box.sender, context, now)).toBe("skipped");
    expect(box.sent).toHaveLength(1);
    expect(box.sent[0]!.idempotencyKey).toBe(id);
  });

  it("records a failure and lets it be retried", async () => {
    const [id] = await queue();
    const broken: Sender = {
      kind: "resend",
      send: async () => {
        throw new Error("rate_limit_exceeded: slow down");
      },
    };
    await expect(deliverEmail(db, id!, broken, context, now)).rejects.toThrow("slow down");
    expect(await stored()).toMatchObject({ status: "failed", attempts: 1 });
    expect(await pendingEmailIds(db, 10, now)).toEqual([id]);
    await sendAll();
    expect(await stored()).toMatchObject({ status: "sent", attempts: 2, error: null });
  });

  it("retries a send that stalled, but not one in progress", async () => {
    const [id] = await queue();
    await db.update(s.emailOutbox).set({ status: "sending", updatedAt: now });
    expect(await pendingEmailIds(db, 10, now)).toEqual([]);
    expect(await pendingEmailIds(db, 10, new Date(now.getTime() + 600_000))).toEqual([id]);
  });

  it("only prints in development without Resend, and fails loudly in production", async () => {
    const printed: string[] = [];
    const [id] = await queue();
    const terminal = chooseSender({ production: false, print: (m) => void printed.push(m) });
    expect(await deliverEmail(db, id!, terminal, context, now)).toBe("logged");
    expect(printed[0]).toContain("a@example.com");

    const none = chooseSender({ production: true });
    expect(none.kind).toBe("none");
    await expect(none.send({} as OutgoingEmail)).rejects.toThrow("Email isn't set up");
    expect(chooseSender({ apiKey: "re_x", from: "a@b.co", production: true }).kind).toBe("resend");
  });

  it("puts the white Foundation logo on every template's dark background", async () => {
    const sample = {
      waitlistId: "4b3f2a10-0000-4000-8000-000000000000",
      name: "Ada",
      cohortName: "Winter Class",
      assignmentId: "4b3f2a10-0000-4000-8000-000000000001",
      assignmentTitle: "Week 1",
    };
    for (const template of Object.keys(emailProps)) {
      const { react } = buildEmail(template, sample, { ...context, queuedAt: now });
      const html = await render(react);
      expect(html, template).toContain(
        `src="${context.siteUrl}/brand/solana-foundation-logo-white.png"`,
      );
      expect(html, template).toContain('alt="Solana Foundation"');
      expect(html, template).toContain("background-color:#0e0e10");
    }
  });

  it("can build every template, and refuses unknown or incomplete ones", () => {
    const sample = {
      waitlistId: "4b3f2a10-0000-4000-8000-000000000000",
      name: "Ada",
      cohortName: "Winter Class",
      assignmentId: "4b3f2a10-0000-4000-8000-000000000001",
      assignmentTitle: "Week 1",
    };
    for (const template of Object.keys(emailProps)) {
      const built = buildEmail(template, sample, { ...context, queuedAt: now });
      expect(built.subject.length, template).toBeGreaterThan(5);
    }
    expect(() => buildEmail("toString", sample, { ...context, queuedAt: now })).toThrow();
    expect(() => buildEmail("application-received", {}, { ...context, queuedAt: now })).toThrow();
  });
});

describe("applying", () => {
  it("needs open applications and a linked GitHub account", async () => {
    expect((await openCohorts(db, now)).map((c) => c.id)).toEqual([cohortId]);
    expect(await openCohorts(db, afterDeadline)).toEqual([]);
    expect(await save(await user("ada"), "submit", complete, afterDeadline)).toMatchObject({
      ok: false,
      message: "Applications are closed for this class.",
    });

    const wallet = await resolveSignIn(db, identityFromWallet("So11111111111111111111"), null);
    if ("error" in wallet) throw new Error(wallet.error);
    expect(await save(wallet.userId, "submit")).toMatchObject({
      ok: false,
      message: "Link your GitHub account before applying.",
    });
  });

  it("keeps an unfinished draft private, then requires every answer to submit", async () => {
    const userId = await user("ada");
    const partial = { ...complete, why: "", commitment: false };
    expect(await save(userId, "draft", partial)).toEqual({
      ok: true,
      status: "draft",
      emailIds: [],
    });
    expect(await listForReview(db)).toEqual([]);

    const refused = await save(userId, "submit", partial);
    expect(refused.ok).toBe(false);
    expect(!refused.ok && Object.keys(refused.errors ?? {}).sort()).toEqual(["commitment", "why"]);

    const tooLong = await save(userId, "draft", { ...complete, why: "x".repeat(2001) });
    expect(tooLong.ok).toBe(false);
  });

  it("refuses a web address in the name, which is used in emails", async () => {
    const result = await save(await user("ada"), "submit", {
      ...complete,
      name: "Visit https://spam.example",
    });
    expect(!result.ok && result.errors?.name).toBeTruthy();
  });

  it("takes the GitHub name from the account, and ignores extra fields", async () => {
    const userId = await user("ada");
    await save(userId, "submit", { ...complete, githubUsername: "someone-else", status: "x" });
    const row = (await getMyApplication(db, userId, cohortId))!;
    expect(row.status).toBe("submitted");
    expect(row.answers).toMatchObject({
      githubUsername: "ada",
      email: "ada@example.com",
      xHandle: "ada",
    });
    expect(row.answers).not.toHaveProperty("status");
  });

  it("allows edits until the deadline, without going back to draft or emailing again", async () => {
    const { userId } = await submitted();
    expect(await sendAll()).toHaveLength(1);

    const edit = await save(userId, "draft", { ...complete, build: "An escrow" });
    expect(edit).toEqual({ ok: true, status: "submitted", emailIds: [] });
    expect((await getMyApplication(db, userId, cohortId))!.answers.build).toBe("An escrow");
    // A submitted application can't be edited into an incomplete one.
    expect((await save(userId, "submit", { ...complete, why: "" })).ok).toBe(false);
    expect((await save(userId, "submit", complete, afterDeadline)).ok).toBe(false);
  });

  it("keeps one application per person per class, each their own", async () => {
    const first = await submitted("ada");
    const second = await submitted("grace");
    await save(first.userId, "submit");
    expect(await db.$count(s.applications)).toBe(2);
    expect(await listMyApplications(db, second.userId)).toHaveLength(1);
  });
});

describe("reviewing", () => {
  const mentor = () => user("mentor");

  it("walks the whole journey: apply, comment, review, accept, email", async () => {
    const { userId, id } = await submitted();
    const staff = await mentor();
    const [received] = await sendAll();
    expect(received!.subject).toContain("We got your application");

    await addComment(db, id, staff, "  Strong answers  ");
    await markUnderReview(db, id, staff);
    const ids = await decide(db, id, "accepted", staff, now);
    expect(ids).toHaveLength(1);

    const [accepted] = await sendAll();
    expect(accepted!.to).toBe("ada@example.com");
    expect(accepted!.subject).toBe("You're in: Winter Class");
    expect(accepted!.text).toContain("https://discord.gg/example");

    expect(await member(userId)).toMatchObject({ role: "student", status: "active" });
    const viewer = (await getViewer(db, userId))!;
    expect(hasRole(viewer, "student", { cohortId })).toBe(true);
    expect((await listMyApplications(db, userId))[0]!.status).toBe("accepted");

    const detail = (await getForReview(db, id))!;
    expect(detail.comments.map((c) => c.body)).toEqual(["Strong answers"]);
    expect(detail.decidedByName).toBe("mentor");
    // What applicants are given carries no comments or reviewer.
    expect(Object.keys((await listMyApplications(db, userId))[0]!).sort()).toEqual([
      "cohort",
      "id",
      "status",
    ]);

    const actions = (await db.select().from(s.auditLog)).map((row) => row.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "application.submit",
        "application.comment",
        "application.review",
        "application.decide",
      ]),
    );
  });

  it("sends one email per decision, however often the button is pressed", async () => {
    const { id } = await submitted();
    const staff = await mentor();
    await sendAll();
    const results = await Promise.allSettled([
      decide(db, id, "accepted", staff, now),
      decide(db, id, "accepted", staff, new Date(now.getTime() + 1)),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await sendAll()).toHaveLength(1);
  });

  it("locks the application once decided", async () => {
    const { userId, id } = await submitted();
    await decide(db, id, "waitlisted", await mentor(), now);
    expect(await save(userId, "submit")).toMatchObject({ ok: false });
    const row = (await getMyApplication(db, userId, cohortId))!;
    const [cohort] = await openCohorts(db, now);
    expect(canEdit(row.status, cohort!, now)).toBe(false);
    expect(await member(userId)).toBeUndefined();
  });

  it("drops the place if an acceptance is changed, and restores it if re-accepted", async () => {
    const { userId, id } = await submitted();
    const staff = await mentor();
    await decide(db, id, "accepted", staff, now);
    await decide(db, id, "rejected", staff, new Date(now.getTime() + 1));
    expect(await member(userId)).toMatchObject({ status: "dropped" });
    await decide(db, id, "accepted", staff, new Date(now.getTime() + 2));
    expect(await member(userId)).toMatchObject({ status: "active", role: "student" });
    // A waitlisted application can be accepted later; each change is its own email.
    expect((await sendAll()).length).toBe(4);
  });

  it("never demotes a TA, and won't undo a graduate", async () => {
    const { userId, id } = await submitted();
    const staff = await mentor();
    await db.insert(s.cohortMembers).values({ cohortId, userId, role: "ta" });
    await decide(db, id, "accepted", staff, now);
    expect(await member(userId)).toMatchObject({ role: "ta" });
    await decide(db, id, "rejected", staff, new Date(now.getTime() + 1));
    expect(await member(userId)).toMatchObject({ role: "ta", status: "active" });

    await db.update(s.cohortMembers).set({ status: "graduated" });
    await expect(decide(db, id, "accepted", staff, now)).rejects.toThrow(/graduated/);
  });

  it("can't see or act on a draft", async () => {
    const userId = await user("ada");
    await save(userId, "draft");
    const row = (await getMyApplication(db, userId, cohortId))!;
    const staff = await mentor();
    expect(await getForReview(db, row.id)).toBeNull();
    await expect(decide(db, row.id, "accepted", staff, now)).rejects.toThrow(ReviewError);
    await expect(addComment(db, row.id, staff, "hi")).rejects.toThrow(ReviewError);
    await expect(markUnderReview(db, row.id, staff)).rejects.toThrow(ReviewError);
  });

  it("filters the queue", async () => {
    const { id } = await submitted("ada");
    await submitted("grace");
    await decide(db, id, "accepted", await mentor(), now);
    expect(await listForReview(db, { status: "accepted" })).toHaveLength(1);
    expect(await listForReview(db, { cohortId })).toHaveLength(2);
  });
});

describe("routes", () => {
  it("won't let the staff area take over the waitlist pages", () => {
    expect(staffPathFrom("/waitlist")).toBe("/staff");
  });
});
