import Link from "next/link";
import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { AdminShell } from "@/components/admin/shell";
import { cardClass } from "@/components/admin/ui";
import { LocalTime } from "@/components/brand/local-time";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";

export default async function Page() {
  const viewer = await requireStaff("ta");
  const db = getDb();
  const now = new Date();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayEnd = new Date(dayStart.getTime() + 86_400_000);

  const [applications, submissions, reviews, sessions] = await Promise.all([
    db.$count(s.applications, inArray(s.applications.status, ["submitted", "under_review"])),
    db.$count(s.submissions, eq(s.submissions.status, "pending_review")),
    db.$count(s.reviews, eq(s.reviews.status, "pending")),
    db
      .select({
        id: s.classSessions.id,
        title: s.classSessions.title,
        startsAt: s.classSessions.startsAt,
      })
      .from(s.classSessions)
      .where(and(gte(s.classSessions.startsAt, dayStart), lt(s.classSessions.startsAt, dayEnd))),
  ]);

  const tiles = [
    {
      label: "Pending applications",
      value: applications,
      href: staffHref("/applications"),
    },
    { label: "PRs waiting for review", value: submissions, href: staffHref("/submissions") },
    {
      label: "Reviews to moderate",
      value: reviews,
      href: viewer.staffRole === "mentor" ? staffHref("/reviews") : undefined,
    },
  ];

  return (
    <AdminShell viewer={viewer} path="" title="Overview">
      <ul className="grid gap-4 sm:grid-cols-3">
        {tiles.map((tile) => (
          <li key={tile.label} className={cardClass}>
            <p className="font-display text-5xl">{tile.value}</p>
            {tile.href ? (
              <Link href={tile.href} className="underline hover:text-green">
                {tile.label}
              </Link>
            ) : (
              <p>{tile.label}</p>
            )}
          </li>
        ))}
      </ul>
      <h2 className="mt-8 text-xl font-bold">Today&apos;s sessions (UTC day)</h2>
      {sessions.length === 0 ? (
        <p className="mt-2 text-muted">No sessions today.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {sessions.map((session) => (
            <li key={session.id} className={cardClass}>
              <Link
                href={staffHref(`/sessions/${session.id}/attendance`)}
                className="font-bold underline hover:text-green"
              >
                {session.title}
              </Link>{" "}
              · <LocalTime iso={session.startsAt.toISOString()} />
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
