/** One class: attendance against the threshold, and the certificate checklist. */
import Link from "next/link";
import { ProgressSteps } from "@/components/brand/progress-steps";
import type { myProgress } from "@/lib/coursework/progress";
import { cn } from "@/lib/utils";

type Entry = Awaited<ReturnType<typeof myProgress>>[number];

export function ClassProgress({
  entry: { place, progress },
  rank,
}: {
  entry: Entry;
  rank?: { rank: number; of: number; points: number };
}) {
  const { percent } = progress.attendance;
  const enough = percent !== null && percent >= place.threshold;

  return (
    <article className="space-y-4">
      <h3 className="text-xl font-bold">
        {place.name}
        {place.status === "graduated" && <span className="text-green"> · Graduated</span>}
      </h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border-subtle bg-bg-raised p-4">
          <p className="font-semibold">Attendance</p>
          <p className={cn("mt-1 font-display text-5xl", enough ? "text-green" : "text-cream")}>
            {percent === null ? "—" : `${percent}%`}
          </p>
          <div aria-hidden="true" className="relative mt-3 h-2 rounded-full bg-line/50">
            <div
              className={cn("h-full rounded-full", enough ? "bg-green" : "bg-orange")}
              style={{ width: `${percent ?? 0}%` }}
            />
            <div
              className="absolute -top-1 h-4 w-0.5 bg-cream"
              style={{ left: `${Math.min(place.threshold, 99)}%` }}
            />
          </div>
          <p className="mt-2 text-sm text-muted">{place.threshold}% needed for a certificate</p>
        </div>
        <div className="rounded-xl border border-border-subtle bg-bg-raised p-4">
          <p className="font-semibold">Leaderboard</p>
          <p className="mt-1 font-display text-5xl">{rank ? `#${rank.rank}` : "—"}</p>
          <p className="mt-2 text-sm text-muted">
            {rank ? `of ${rank.of} · ${rank.points} points` : "No ranking yet"}
          </p>
          <Link
            href={`/dashboard/leaderboard?class=${place.slug}`}
            className="mt-2 inline-block text-sm font-bold underline hover:text-green"
          >
            See the leaderboard
          </Link>
        </div>
      </div>
      <ProgressSteps
        title="Certificate checklist"
        steps={progress.items.map((item) => ({
          label: item.label,
          done: item.done,
          detail: item.detail,
        }))}
      />
      {progress.eligible && (
        <p className="rounded-xl border border-green p-3 text-green">
          {progress.stillToCome
            ? "You meet every requirement so far. Keep it up to the end of the class."
            : "You meet every requirement for the certificate. Certificates are issued by a mentor."}
        </p>
      )}
    </article>
  );
}
