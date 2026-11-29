/** The staff area's address is configurable (SPEC §4.3). Pure, so `proxy.ts` can use it. */
const TAKEN = [
  "api",
  "apply",
  "class",
  "dashboard",
  "faq",
  "login",
  "people",
  "privacy",
  "reviews",
  "schedule",
  "settings",
  "syllabus",
  "terms",
  "updates",
  "waitlist",
];

/** A single segment like "/staff". Anything unusable falls back to the default. */
export function staffPathFrom(value: string | undefined) {
  const match = /^\/([a-z0-9-]{1,40})$/.exec(value ?? "");
  return match && !TAKEN.includes(match[1]!) ? match[0] : "/staff";
}

export type StaffRoute =
  /** Not part of the staff area. */
  | { kind: "other" }
  /** The default path when a custom one is set: pretend it doesn't exist. */
  | { kind: "hidden" }
  | { kind: "staff"; internal: string; isLogin: boolean };

/** Maps a public path to the page under `app/staff`. */
export function matchStaffRoute(pathname: string, staffPath: string): StaffRoute {
  const under = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  if (under(staffPath)) {
    const rest = pathname.slice(staffPath.length);
    return { kind: "staff", internal: `/staff${rest}`, isLogin: rest === "/login" };
  }
  return under("/staff") ? { kind: "hidden" } : { kind: "other" };
}
