import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/brand/empty-state";
import { LocalTime } from "@/components/brand/local-time";
import { StatusChip } from "@/components/brand/status-chip";
import { PageLoading } from "@/components/site/page-loading";
import { requireViewer } from "@/lib/auth/require-role";
import { listArchive } from "@/lib/coursework/materials";
import { getDb } from "@/lib/db/client";
import { liveWindow } from "@/lib/schedule/time";

export const metadata: Metadata = { title: "Sessions & materials", robots: { index: false } };

type Session = Awaited<ReturnType<typeof listArchive>>[number];

function SessionList({ sessions }: { sessions: Session[] }) {
  return (
    <ul className="mt-3 space-y-3">
      {sessions.map((session) => (
        <li
          key={session.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-bg-raised p-4"
        >
          <span className="min-w-0">
            <Link
              href={`/dashboard/sessions/${session.id}`}
              className="block font-bold hover:text-green"
            >
              {session.title}
            </Link>
            <span className="block text-sm text-muted">
              {session.cohort} · week {session.week} ·{" "}
              <LocalTime iso={session.startsAt.toISOString()} />
              {session.isDemoDay && <span className="text-yellow"> · Demo Day</span>}
              {" · "}
              {session.materialCount === 1 ? "1 item" : `${session.materialCount} items`}
            </span>
          </span>
          {session.attendance && <StatusChip status={session.attendance} />}
        </li>
      ))}
    </ul>
  );
}

async function Archive() {
  const viewer = await requireViewer("/dashboard/sessions");
  const sessions = await listArchive(getDb(), viewer.id);
  const now = new Date();
  const finished = sessions.filter((session) => liveWindow(session).closes < now);
  const coming = sessions.filter((session) => liveWindow(session).closes >= now).reverse();

  return (
    <>
      <h1 className="text-4xl font-bold">Sessions &amp; materials</h1>
      <p className="mt-2 text-muted">
        Slides, code and links shared in class, and your attendance.
      </p>
      {sessions.length === 0 && (
        <div className="mt-8">
          <EmptyState title="Nothing here yet">
            Sessions appear here once you have a place in a class and they&apos;re scheduled.
          </EmptyState>
        </div>
      )}
      {finished.length > 0 && (
        <section className="mt-8">
          <h2 className="text-2xl font-bold">Past sessions</h2>
          <SessionList sessions={finished} />
        </section>
      )}
      {coming.length > 0 && (
        <section className="mt-8">
          <h2 className="text-2xl font-bold">Coming up</h2>
          <SessionList sessions={coming} />
        </section>
      )}
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Archive />
    </Suspense>
  );
}
