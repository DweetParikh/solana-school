import { cn } from "@/lib/utils";
import { LocalTime } from "./local-time";
import { PillButton } from "./pill-button";
import { StatusChip } from "./status-chip";

export type JoinState = "open" | "not_yet" | "ended" | "students_only";

const joinLabels: Record<JoinState, string> = {
  open: "Join Google Meet",
  not_yet: "Join opens 10 min before",
  ended: "Session ended",
  students_only: "Students only",
};

/**
 * Takes server actions, never a Meet URL: the link is only resolved on the server
 * when an authorised viewer clicks Join.
 */
export function SessionCard({
  title,
  week,
  startsAt,
  durationMin,
  isDemoDay = false,
  isNext = false,
  joinState,
  joinAction,
  showCheckIn = true,
  checkInAction,
  attendance,
}: {
  title: string;
  week: number;
  startsAt: string;
  durationMin: number;
  isDemoDay?: boolean;
  isNext?: boolean;
  /** Omit on public lists where the join window isn't evaluated. */
  joinState?: JoinState;
  joinAction?: () => Promise<void>;
  showCheckIn?: boolean;
  checkInAction?: () => Promise<void>;
  /** The viewer's own mark, once there is one. */
  attendance?: "present" | "absent" | "excused";
}) {
  return (
    <article
      className={cn(
        "flex flex-col gap-4 rounded-2xl border bg-bg-raised p-5 sm:flex-row sm:items-center sm:justify-between",
        isNext ? "border-purple" : "border-border-subtle",
      )}
    >
      <div>
        <p className="font-mono text-[11px] tracking-[0.15em] text-muted uppercase">
          Week {week}
          {isDemoDay && <span className="text-yellow"> · Demo Day</span>}
          {isNext && <span className="text-purple-light"> · Next session</span>}
        </p>
        <h3 className="mt-1 text-lg font-bold">{title}</h3>
        <p className="mt-1 text-sm text-muted">
          <LocalTime iso={startsAt} /> · {durationMin} min
        </p>
      </div>
      {joinState && (
        <div className="flex flex-wrap items-center gap-3">
          <form action={joinAction}>
            <PillButton type="submit" size="sm" disabled={joinState !== "open"}>
              {joinLabels[joinState]}
            </PillButton>
          </form>
          {joinState !== "students_only" &&
            showCheckIn &&
            (attendance && attendance !== "present" ? (
              <StatusChip status={attendance} />
            ) : (
              <form action={checkInAction}>
                <PillButton
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={attendance === "present" || joinState !== "open"}
                >
                  {attendance === "present" ? "Checked in ✓" : "Check in"}
                </PillButton>
              </form>
            ))}
        </div>
      )}
    </article>
  );
}
