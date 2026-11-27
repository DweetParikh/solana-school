export function formatDateTime(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: "short",
  }).format(new Date(iso));
}

/** Calendar dates ("2026-08-31") carry no timezone, so they are formatted in UTC. */
export function formatDate(date: string | Date, options: Intl.DateTimeFormatOptions = {}) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...options,
    timeZone: "UTC",
  }).format(new Date(date));
}

/** "Aug 31 – Oct 16, 2026 · Mon / Wed / Fri · 1.5 hours per session", using what's set. */
export function formatSchedule(cohort: {
  startDate: string | null;
  endDate: string | null;
  days: string | null;
  sessionMinutes: number | null;
}) {
  const { startDate, endDate, days, sessionMinutes } = cohort;
  return [
    startDate && endDate ? formatDateRange(startDate, endDate) : null,
    days,
    sessionMinutes ? `${sessionMinutes / 60} hours per session` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "Aug 31 – Oct 16, 2026" */
export function formatDateRange(start: string, end: string) {
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${formatDate(start, sameYear ? { year: undefined } : {})} – ${formatDate(end)}`;
}
