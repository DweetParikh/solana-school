/** SPEC §12 seed data. Safe to re-run: existing rows are left alone, so admin edits survive. */
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { defaultSiteCopy } from "../site-copy";
import * as s from "./schema";

type SeedDb = PgDatabase<PgQueryResultHKT, typeof s>;

const marqueePhrases = [
  "Debug together",
  "Ship for Demo Day",
  "From first PDA",
  "To Colosseum",
  "Come curious",
  "Leave shipping",
];

const formatStats = (demoDayLabel: string) =>
  [
    { value: "7", label: "Weeks of hands-on building" },
    { value: "21", label: "Live sessions, Mon/Wed/Fri" },
    { value: "1.5h", label: "Per session, built live in class" },
    { value: "1", label: demoDayLabel },
  ] as const;

const cohortRows: (typeof s.cohorts.$inferInsert)[] = [
  {
    slug: "winter-2027",
    name: "Winter Class",
    season: "winter",
    year: 2027,
    status: "upcoming",
    featuredInNav: true,
    navLabel: "Winter Class",
    navOrder: 1,
    theme: { season: "winter" },
    stats: [...formatStats("Demo Day to ship for")],
    marqueePhrases,
    hero: {
      tag: "Solana School · Winter Class",
      headline: "This winter\nis for\nbuilders",
      highlight: "builders",
      stateLine: "Details coming soon",
      subtext: "Dates, tracks and applications will be announced right here and on Discord.",
      applyClosedLabel: "Applications opening soon",
      applyOpenLabel: "Apply",
      discordLabel: "Get updates on Discord",
      blobLabel: "Solana School\nWinter Class",
      statsNote:
        "Format based on Fall 2026. The final winter schedule, length and tracks will be announced.",
    },
  },
  {
    slug: "fall-2026",
    name: "Fall Class 2026",
    season: "fall",
    year: 2026,
    startDate: "2026-08-31",
    endDate: "2026-10-16",
    days: "Mon / Wed / Fri",
    sessionMinutes: 90,
    status: "completed",
    featuredInNav: true,
    navLabel: "Fall Class",
    navOrder: 2,
    theme: { season: "fall" },
    stats: [...formatStats("Demo Day to ship for")],
    marqueePhrases,
    hero: {
      tag: "Solana School · Fall Class · Showcase",
      headline: "Fall 2026\nDemo Day winners",
      highlight: "winners",
      blobLabel: "Solana School\nFall Class",
    },
  },
];

const syllabus: { week: number; title: string }[] = [
  { week: 1, title: "Solana architecture, PDAs & your dev environment" },
  { week: 2, title: "Anchor: build a vault & escrow from scratch" },
  { week: 3, title: "Token-2022 & transfer hooks" },
  { week: 4, title: "Native Rust with Pinocchio & CU optimization" },
  { week: 5, title: "Metaplex, Codama & client generation" },
  { week: 6, title: "Indexing with Geyser & real-time streams" },
  { week: 7, title: "Office hours with Solana Foundation DevRel" },
  { week: 7, title: "Demo Day: practice presenting, get ready for Colosseum" },
];

type TeamSeed = Pick<
  typeof s.teamMembers.$inferInsert,
  "name" | "roleLine" | "bio" | "group" | "ringColor" | "order"
>;

const team: TeamSeed[] = [
  {
    name: "Andre Correia",
    roleLine: "Main host · Head of DevRel",
    bio: "Head of Developer Relations at Solana Foundation. Brings the guest lecturers and the hard questions.",
    group: "host",
    ringColor: "purple",
    order: 1,
  },
  {
    name: "Chaerin Kim",
    roleLine: "Main host · Developer Relations",
    bio: "Developer Relations at Solana Foundation. With you at every session, from your first PDA to Demo Day.",
    group: "host",
    ringColor: "green",
    order: 2,
  },
  {
    name: "Aryan Singh",
    roleLine: "Teaching assistant",
    bio: "Solana Summer School alum & developer, currently a 3rd-year undergraduate. Was in your seat last cohort.",
    group: "ta",
    ringColor: "yellow",
    order: 3,
  },
  {
    name: "Javier Bonilla",
    roleLine: "Teaching assistant",
    bio: "Solana Summer School graduate, University of Michigan class of 2026. Solo developer building in crypto since December 2025.",
    group: "ta",
    ringColor: "yellow",
    order: 4,
  },
];

// Unpublished entries are placeholders for admins to finish.
const faqRows: (typeof s.faqs.$inferInsert)[] = [
  {
    question: "Is attendance checked?",
    answer:
      "Yes. Attendance is checked. It isn't the only completion criterion, but it may be referenced later.",
    published: true,
  },
  {
    question: "Do I have to attend Demo Day?",
    answer: "Yes. Demo Day attendance is **required** to complete the course.",
    published: true,
  },
  {
    question: "Where does communication happen?",
    answer: "All communication happens on Discord.",
    published: true,
  },
  {
    question: "Are sessions recorded?",
    answer:
      "No. Class materials are shared after each session, but recordings are **not** provided.",
    published: true,
  },
  ...[
    "What is the time commitment?",
    "What are the prerequisites?",
    "What does it cost?",
    "Which timezones does the class work for?",
  ].map((question) => ({ question, answer: "_Answer coming soon._", published: false })),
].map((row, i) => ({ ...row, order: i + 1 }));

const sampleReviews = [
  "Replace this with a real review from a cohort member. Keep it honest and specific.",
  "What did you build? What clicked? What would you tell the next cohort?",
  "Short reviews work great too.",
  "Reviews can also come from guest lecturers, TAs or alumni of earlier cohorts.",
  "Paste the exact words people sent you so the wall stays authentic.",
  "Add as many as you like. The wall lays itself out.",
];

const badgeRows: (typeof s.badges.$inferInsert)[] = [
  { slug: "first-pda", name: "First PDA", description: "Derived and used your first PDA." },
  { slug: "shipped-to-devnet", name: "Shipped to Devnet", description: "Deployed to devnet." },
  {
    slug: "perfect-attendance",
    name: "Perfect Attendance",
    description: "Attended every live session.",
  },
  { slug: "helpful-builder", name: "Helpful Builder", description: "Awarded by a TA." },
  { slug: "demo-day-winner", name: "Demo Day Winner", description: "Placed on Demo Day." },
];

export async function seedDatabase(db: SeedDb, { discordUrl }: { discordUrl: string }) {
  await db.transaction(async (tx) => {
    await tx.insert(s.cohorts).values(cohortRows).onConflictDoNothing();
    const cohorts = await tx.query.cohorts.findMany();
    const fall = cohorts.find((c) => c.slug === "fall-2026");
    if (!fall) throw new Error("fall-2026 cohort missing after insert");

    await tx
      .insert(s.syllabusItems)
      .values(
        syllabus.map((item, i) => ({ ...item, cohortId: fall.id, order: i + 1, published: true })),
      )
      .onConflictDoNothing();

    await tx
      .insert(s.teamMembers)
      .values(team.map((member) => ({ ...member, cohortId: fall.id, published: true })))
      .onConflictDoNothing();

    await tx.insert(s.faqs).values(faqRows).onConflictDoNothing();

    const socials = [
      { platform: "x", url: "https://x.com/" },
      { platform: "youtube", url: "https://www.youtube.com/" },
      { platform: "linkedin", url: "https://www.linkedin.com/" },
      { platform: "discord", url: discordUrl },
      { platform: "instagram", url: "https://www.instagram.com/" },
    ] as const;
    await tx
      .insert(s.socialLinks)
      .values(socials.map((link, i) => ({ ...link, order: i + 1 })))
      .onConflictDoNothing();

    await tx
      .insert(s.siteSettings)
      .values([
        { key: "cohort_pointers", value: { next: "winter-2027", current: "fall-2026" } },
        { key: "default_theme", value: { season: "winter" } },
        { key: "site_copy", value: defaultSiteCopy },
      ])
      .onConflictDoNothing();

    // Samples stay pending, so the public wall starts empty. They have no natural key.
    if ((await tx.$count(s.reviews)) === 0) {
      await tx.insert(s.reviews).values(
        sampleReviews.map((body) => ({
          body,
          cohortId: fall.id,
          authorName: "Sample reviewer",
          authorSubtitle: "Fall 2026",
          status: "pending" as const,
        })),
      );
    }

    await tx.insert(s.badges).values(badgeRows).onConflictDoNothing();
  });
}
