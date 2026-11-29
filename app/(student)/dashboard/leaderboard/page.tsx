import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/brand/empty-state";
import { ClassPicker } from "@/components/dashboard/class-picker";
import { PageLoading } from "@/components/site/page-loading";
import { requireViewer } from "@/lib/auth/require-role";
import { studentPlaces } from "@/lib/coursework/places";
import { getDb } from "@/lib/db/client";
import { isListedAnonymously, leaderboard } from "@/lib/rewards/leaderboard";
import { ATTENDANCE_POINTS } from "@/lib/rewards/points";
import { cn } from "@/lib/utils";
import { setOptOutAction } from "../actions";

export const metadata: Metadata = { title: "Leaderboard", robots: { index: false } };

async function Board({ searchParams }: Pick<PageProps<"/dashboard/leaderboard">, "searchParams">) {
  const viewer = await requireViewer("/dashboard/leaderboard");
  const db = getDb();
  const places = await studentPlaces(db, viewer.id);
  const { class: requested } = await searchParams;
  const place = places.find((item) => item.slug === requested) ?? places[0];
  const [rows, anonymous] = await Promise.all([
    place ? leaderboard(db, viewer.id, place.cohortId) : null,
    isListedAnonymously(db, viewer.id),
  ]);

  return (
    <>
      <h1 className="text-4xl font-bold">Leaderboard</h1>
      <p className="mt-2 text-muted">
        Points come from approved assignments and from attending ({ATTENDANCE_POINTS} a session).
      </p>
      {!place || !rows ? (
        <div className="mt-8">
          <EmptyState title="Students only">
            The leaderboard opens once you have a place in a class.
          </EmptyState>
        </div>
      ) : (
        <>
          <ClassPicker basePath="/dashboard/leaderboard" classes={places} selected={place.slug} />
          <h2 className="sr-only">{place.name}</h2>
          <div className="mt-6 overflow-x-auto rounded-2xl border border-border-subtle">
            <table className="w-full text-left">
              <thead className="font-mono text-xs tracking-[0.1em] text-muted uppercase">
                <tr>
                  <th scope="col" className="p-3">
                    Rank
                  </th>
                  <th scope="col" className="p-3">
                    Builder
                  </th>
                  <th scope="col" className="p-3">
                    Badges
                  </th>
                  <th scope="col" className="p-3 text-right">
                    Points
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr
                    key={i}
                    className={cn("border-t border-border-subtle", row.isMe && "bg-purple/15")}
                  >
                    <td className="p-3 font-display text-2xl">{row.rank}</td>
                    <td className="p-3 font-bold">
                      {row.name}
                      {row.isMe && <span className="text-purple-light"> (you)</span>}
                    </td>
                    <td className="p-3 text-sm text-muted">{row.badges.join(", ") || "—"}</td>
                    <td className="p-3 text-right font-mono">{row.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <form
        action={setOptOutAction.bind(null, !anonymous)}
        className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-bg-raised p-5"
      >
        <p className="max-w-md">
          {anonymous
            ? "Others see you as “Anonymous builder”, without your badges. You still see your own name."
            : "Your name and badges are visible to the other students in your class."}
        </p>
        <button
          type="submit"
          className="cursor-pointer rounded-full border-2 border-line px-4 py-2 text-sm font-bold hover:border-green"
        >
          {anonymous ? "Show my name" : "Hide my name"}
        </button>
      </form>
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/dashboard/leaderboard">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Board searchParams={searchParams} />
    </Suspense>
  );
}
