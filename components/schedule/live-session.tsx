/** A session with the buttons this viewer is allowed to use. */
import { checkInAction, getJoinLink } from "@/app/(public)/schedule/actions";
import { SessionCard } from "@/components/brand/session-card";
import { windowState } from "@/lib/schedule/time";
import type { AttendanceStatus } from "@/lib/schedule/attendance";

export type SessionView = {
  id: string;
  title: string;
  week: number;
  startsAt: Date;
  durationMin: number;
  isDemoDay: boolean;
};

export function LiveSession({
  session,
  from,
  now,
  member,
  student,
  attendance,
  isNext = false,
}: {
  session: SessionView;
  from: "/schedule" | "/dashboard";
  now: Date;
  /** May join: has a place in the class, or is verified staff. */
  member: boolean;
  /** May check in. */
  student: boolean;
  attendance?: AttendanceStatus;
  isNext?: boolean;
}) {
  return (
    <SessionCard
      title={session.title}
      week={session.week}
      startsAt={session.startsAt.toISOString()}
      durationMin={session.durationMin}
      isDemoDay={session.isDemoDay}
      isNext={isNext}
      joinState={member ? windowState(session, now) : "students_only"}
      joinAction={member ? getJoinLink.bind(null, session.id, from) : undefined}
      showCheckIn={student || attendance !== undefined}
      checkInAction={student ? checkInAction.bind(null, session.id, from) : undefined}
      attendance={attendance}
    />
  );
}
