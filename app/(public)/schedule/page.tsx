import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState } from "@/components/brand/empty-state";
import { CohortFilter } from "@/components/site/cohort-filter";
import { PageLoading } from "@/components/site/page-loading";
import { CalendarLinks } from "@/components/schedule/calendar-links";
import { LiveSession } from "@/components/schedule/live-session";
import { ScheduleNotice } from "@/components/schedule/notice";
import { RefreshAt } from "@/components/schedule/refresh-at";
import { getCurrentViewer } from "@/lib/auth/require-role";
import { getStaffContext } from "@/lib/auth/require-staff";
import { getSessions, getSite } from "@/lib/data/public";
import { getDb } from "@/lib/db/client";
import { env } from "@/lib/env";
import { canCheckIn, getMembership, myAttendance } from "@/lib/schedule/access";
import { calendarTokenFor } from "@/lib/schedule/feed";
import { pickScheduleCohort } from "@/lib/schedule/pick";
import { liveWindow } from "@/lib/schedule/time";

export const metadata: Metadata = { title: "Schedule" };

async function Schedule({ searchParams }: Pick<PageProps<"/schedule">, "searchParams">) {
  // What's open depends on the time of this request.
  await connection();
  const now = new Date();
  const [{ cohorts, current, next }, params, viewer] = await Promise.all([
    getSite(),
    searchParams,
    getCurrentViewer(),
  ]);
  const all = await Promise.all(
    cohorts.map(async (cohort) => ({ cohort, sessions: await getSessions(cohort.id) })),
  );

  // Your own classes come first, then the current and next ones.
  const mine = (viewer?.memberships ?? [])
    .filter((membership) => membership.status !== "dropped")
    .map((membership) => membership.cohortId);
  const candidates = [...mine, current?.id, next?.id].flatMap(
    (id) => all.find((entry) => entry.cohort.id === id) ?? [],
  );
  const chosen =
    all.find((entry) => entry.cohort.slug === params.cohort) ?? pickScheduleCohort(candidates, now);
  if (!chosen) return <EmptyState title="No classes yet" />;
  const { cohort, sessions } = chosen;

  const db = getDb();
  const membership = viewer ? await getMembership(db, viewer.id, cohort.id) : undefined;
  const verifiedStaff = Boolean(viewer?.staffRole && (await getStaffContext()).state === "ready");
  const marks = viewer
    ? await myAttendance(
        db,
        viewer.id,
        sessions.map((session) => session.id),
      )
    : null;
  const calendarToken =
    viewer && mine.length > 0 && env.AUTH_SECRET
      ? await calendarTokenFor(db, env.AUTH_SECRET, viewer.id)
      : null;

  const upcoming = sessions.filter((session) => liveWindow(session).closes >= now);
  const past = sessions.filter((session) => liveWindow(session).closes < now).reverse();
  const card = (session: (typeof sessions)[number], isNext = false) => (
    <li key={session.id}>
      <LiveSession
        session={session}
        from="/schedule"
        now={now}
        member={Boolean(membership) || verifiedStaff}
        student={canCheckIn(membership)}
        attendance={marks?.get(session.id)}
        isNext={isNext}
      />
    </li>
  );

  const chips = all.filter((entry) => entry.sessions.length > 0 || entry === chosen);

  return (
    <>
      <ScheduleNotice code={params.notice} />
      {chips.length > 1 && (
        <div className="mb-6">
          <CohortFilter
            label="Class"
            basePath="/schedule"
            selected={cohort.slug}
            options={chips.map((entry) => ({ slug: entry.cohort.slug, label: entry.cohort.name }))}
          />
        </div>
      )}
      <p className="mb-6 text-muted">
        <b className="text-cream">{cohort.name}</b>. Times are shown in your timezone.
        {!viewer && " Students: sign in to join and check in."}
      </p>

      {sessions.length === 0 ? (
        <EmptyState title="Dates coming soon">
          The session schedule will be announced here and on Discord.
        </EmptyState>
      ) : upcoming.length === 0 ? (
        <EmptyState title="No more sessions">This class has finished its sessions.</EmptyState>
      ) : (
        <ul className="space-y-3">{upcoming.map((session, i) => card(session, i === 0))}</ul>
      )}

      {past.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer font-bold">Past sessions ({past.length})</summary>
          <ul className="mt-3 space-y-3">{past.map((session) => card(session))}</ul>
        </details>
      )}

      <RefreshAt
        times={upcoming.flatMap((session) => {
          const { opens, closes } = liveWindow(session);
          return [opens.toISOString(), closes.toISOString()];
        })}
      />

      <CalendarLinks
        siteUrl={env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}
        cohortSlug={cohort.slug}
        privateToken={calendarToken}
      />
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/schedule">) {
  return (
    <div className="wrap max-w-3xl! pt-14">
      <h1 className="font-display text-5xl uppercase">
        Class <em className="text-green not-italic">schedule</em>
      </h1>
      <div className="mt-6">
        <Suspense fallback={<PageLoading />}>
          <Schedule searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
