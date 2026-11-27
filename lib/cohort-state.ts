/** Pure rules derived from a cohort's status and dates. */
export type CohortStatus = "upcoming" | "applications_open" | "in_session" | "completed";

export type CohortTiming = {
  status: CohortStatus;
  startDate: string | null;
  applicationsOpenAt: Date | null;
  applicationsCloseAt: Date | null;
};

export function applicationsAreOpen(cohort: CohortTiming, now: Date) {
  return (
    cohort.status === "applications_open" &&
    (!cohort.applicationsOpenAt || cohort.applicationsOpenAt <= now) &&
    (!cohort.applicationsCloseAt || cohort.applicationsCloseAt > now)
  );
}

export function stateLine(cohort: CohortTiming, now: Date, upcomingLine?: string) {
  switch (cohort.status) {
    case "applications_open":
      if (applicationsAreOpen(cohort, now)) return "Applications open";
      return cohort.applicationsOpenAt && cohort.applicationsOpenAt > now
        ? "Applications opening soon"
        : "Applications closed";
    case "in_session":
      return "In session";
    case "completed":
      return "Class complete";
    default:
      return upcomingLine || "Details coming soon";
  }
}

/** SPEC §6.2: the applications-open date, otherwise the class start date. */
export function countdownTarget(cohort: CohortTiming, now: Date) {
  if (cohort.status === "in_session" || cohort.status === "completed") return null;
  if (cohort.applicationsOpenAt && cohort.applicationsOpenAt > now) {
    return { iso: cohort.applicationsOpenAt.toISOString(), label: "Applications open in" };
  }
  // Start dates have no time or timezone; midnight UTC is close enough for a countdown.
  const start = cohort.startDate ? new Date(`${cohort.startDate}T00:00:00Z`) : null;
  return start && start > now ? { iso: start.toISOString(), label: "Class starts in" } : null;
}
