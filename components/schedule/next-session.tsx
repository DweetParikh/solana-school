/** The dashboard's next session, with a countdown, Join and Check in (SPEC §5.3). */
import Link from "next/link";
import { CountdownTimer } from "@/components/brand/countdown-timer";
import { getDb } from "@/lib/db/client";
import { canCheckIn, myAttendance, nextSessionFor } from "@/lib/schedule/access";
import { liveWindow } from "@/lib/schedule/time";
import { LiveSession } from "./live-session";
import { RefreshAt } from "./refresh-at";

export async function NextSession({ userId }: { userId: string }) {
  const db = getDb();
  const now = new Date();
  const session = await nextSessionFor(db, userId, now);
  if (!session) return null;
  const marks = await myAttendance(db, userId, [session.id]);
  const { opens, closes } = liveWindow(session);

  return (
    <section className="mt-8 space-y-4">
      <h2 className="text-xl font-bold">
        {session.startsAt <= now ? "Happening now" : "Next session"} · {session.cohortName}
      </h2>
      {session.startsAt > now && (
        <CountdownTimer target={session.startsAt.toISOString()} label="Starts in" />
      )}
      <LiveSession
        session={session}
        from="/dashboard"
        now={now}
        member
        student={canCheckIn(session)}
        attendance={marks.get(session.id)}
        isNext
      />
      <Link href="/schedule" className="inline-block font-bold text-green underline">
        Full schedule →
      </Link>
      <RefreshAt times={[opens.toISOString(), closes.toISOString()]} />
    </section>
  );
}
