/** Timezones and the live window (SPEC §6.3). Pure, so it's safe anywhere. */

export function isTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Some current names are missing from the runtime's list, which still has the old ones. */
const ALSO = ["UTC", "Asia/Kolkata", "Asia/Kathmandu", "Asia/Ho_Chi_Minh", "Europe/Kyiv"];

export const timeZones = () =>
  [...new Set([...Intl.supportedValuesOf("timeZone"), ...ALSO])].sort();

/** What a clock in `timeZone` shows at `date`, as "YYYY-MM-DDTHH:mm". */
export function toZonedInput(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/**
 * The moment a clock in `timeZone` shows `local`. Null if that never happens there (the
 * hour skipped when clocks go forward). A repeated hour means its first occurrence.
 */
export function zonedToUtc(local: string, timeZone: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) || !isTimeZone(timeZone)) return null;
  const wall = Date.parse(`${local}:00Z`);
  if (Number.isNaN(wall)) return null;
  const offsetAt = (time: number) =>
    Date.parse(`${toZonedInput(new Date(time), timeZone)}:00Z`) - time;
  // The zone's offsets a day either side cover both sides of any clock change.
  const candidates = [-86_400_000, 0, 86_400_000]
    .map((shift) => wall - offsetAt(wall + shift))
    .filter((time) => toZonedInput(new Date(time), timeZone) === local)
    .sort((a, b) => a - b);
  return candidates.length > 0 ? new Date(candidates[0]!) : null;
}

/** Join and check-in open this long before the start, and close when the session ends. */
export const OPENS_MINUTES_BEFORE = 10;

export type SessionTiming = { startsAt: Date; durationMin: number };

export function liveWindow({ startsAt, durationMin }: SessionTiming) {
  return {
    opens: new Date(startsAt.getTime() - OPENS_MINUTES_BEFORE * 60_000),
    closes: new Date(startsAt.getTime() + durationMin * 60_000),
  };
}

export function windowState(session: SessionTiming, now: Date) {
  const { opens, closes } = liveWindow(session);
  if (now < opens) return "not_yet" as const;
  return now <= closes ? ("open" as const) : ("ended" as const);
}
