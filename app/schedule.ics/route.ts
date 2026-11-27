/** Calendar feeds (SPEC §5.2). Public by default; `?token=` gives a student's own. */
import type { NextRequest } from "next/server";
import { getDb } from "@/lib/db/client";
import { listPublicSessions } from "@/lib/db/queries/public";
import { getSessions, getSite } from "@/lib/data/public";
import { env } from "@/lib/env";
import { privateCalendar, readCalendarToken } from "@/lib/schedule/feed";
import { buildCalendar } from "@/lib/schedule/ics";
import { pickScheduleCohort } from "@/lib/schedule/pick";

const calendar = (body: string, cacheControl: string) =>
  new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="solana-school.ics"',
      "Cache-Control": cacheControl,
      "X-Robots-Tag": "noindex",
    },
  });

const notFound = () => new Response("Not found", { status: 404 });

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");

  if (token !== null) {
    const userId = env.AUTH_SECRET
      ? await readCalendarToken(getDb(), env.AUTH_SECRET, token)
      : null;
    if (!userId) return notFound();
    // It holds Meet links: nothing in between may keep a copy.
    return calendar(await privateCalendar(getDb(), userId), "private, no-store");
  }

  const slug = request.nextUrl.searchParams.get("cohort");
  const { cohorts, current, next } = await getSite();
  let cohort = cohorts.find((c) => c.slug === slug);
  if (slug && !cohort) return notFound();
  if (!cohort) {
    const candidates = await Promise.all(
      [current, next]
        .filter((c) => c !== undefined)
        .map(async (c) => ({ cohort: c, sessions: await getSessions(c.id) })),
    );
    cohort = pickScheduleCohort(candidates, new Date())?.cohort;
  }
  if (!cohort) return notFound();

  // This query has no meet_url column at all.
  const sessions = await listPublicSessions(getDb(), cohort.id);
  return calendar(
    buildCalendar(
      `Solana School: ${cohort.name}`,
      sessions.map((session) => ({
        ...session,
        description: "The Meet link is on the schedule page for students.",
      })),
    ),
    "public, max-age=300",
  );
}
