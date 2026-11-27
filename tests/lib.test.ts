import { describe, expect, it } from "vitest";
import { timeLeft } from "../lib/countdown";
import { formatDateRange, formatDateTime } from "../lib/format";
import { splitHighlight } from "../lib/headline";
import { isActive } from "../lib/nav";

describe("timeLeft", () => {
  it("splits the remaining time", () => {
    const ms = (((1 * 24 + 2) * 60 + 3) * 60 + 4) * 1000;
    expect(timeLeft(ms, 0)).toEqual({ days: 1, hours: 2, minutes: 3, seconds: 4 });
  });

  it("is null once passed or for an invalid date", () => {
    expect(timeLeft(1000, 1000)).toBeNull();
    expect(timeLeft(Date.parse("nope"), 0)).toBeNull();
  });
});

describe("splitHighlight", () => {
  it("highlights the last occurrence, ignoring case", () => {
    expect(splitHighlight("Demo Day winners", "WINNERS")).toEqual({
      before: "Demo Day ",
      match: "winners",
      after: "",
    });
  });

  it("leaves lines without the word alone", () => {
    expect(splitHighlight("This winter", "builders").match).toBe("");
  });
});

describe("isActive", () => {
  const item = { label: "Winter", href: "/class/winter-2027", also: ["/"] };

  it("matches itself, children and aliases only", () => {
    expect(isActive(item, "/class/winter-2027")).toBe(true);
    expect(isActive(item, "/class/winter-2027/syllabus")).toBe(true);
    expect(isActive(item, "/")).toBe(true);
    expect(isActive(item, "/class/winter-2027-b")).toBe(false);
  });
});

describe("date formatting", () => {
  it("formats a calendar range without shifting days", () => {
    expect(formatDateRange("2026-08-31", "2026-10-16")).toBe("Aug 31 – Oct 16, 2026");
  });

  it("labels the viewer's timezone", () => {
    expect(formatDateTime("2026-09-09T16:00:00Z", "Asia/Kolkata")).toMatch(/9:30\sPM.*GMT\+5:30/);
  });
});
