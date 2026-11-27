import { liveWindow, type SessionTiming } from "./time";

export const hasUpcoming = (sessions: SessionTiming[], now: Date) =>
  sessions.some((session) => liveWindow(session).closes >= now);

/**
 * Which class the schedule opens on, from candidates in order of preference: the first
 * with a session still to come, else the first with any sessions, else the first.
 */
export function pickScheduleCohort<T extends { sessions: SessionTiming[] }>(
  candidates: T[],
  now: Date,
) {
  return (
    candidates.find((candidate) => hasUpcoming(candidate.sessions, now)) ??
    candidates.find((candidate) => candidate.sessions.length > 0) ??
    candidates[0]
  );
}
