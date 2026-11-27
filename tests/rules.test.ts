import { describe, expect, it } from "vitest";
import { applicationsAreOpen, countdownTarget, stateLine } from "../lib/cohort-state";
import { createMemoryLimiter } from "../lib/memory-limiter";
import { defaultSiteCopy, parseSiteCopy } from "../lib/site-copy";
import { safeImage, safeUrl } from "../lib/urls";

const now = new Date("2026-11-27T00:00:00Z");
const cohort = {
  status: "applications_open" as const,
  startDate: "2027-01-11",
  applicationsOpenAt: null,
  applicationsCloseAt: null,
};

describe("cohort state", () => {
  it("opens applications only inside the window", () => {
    expect(applicationsAreOpen(cohort, now)).toBe(true);
    expect(applicationsAreOpen({ ...cohort, applicationsCloseAt: now }, now)).toBe(false);
    expect(applicationsAreOpen({ ...cohort, status: "upcoming" }, now)).toBe(false);
  });

  it("describes closed and future windows", () => {
    const future = new Date("2026-12-01T00:00:00Z");
    expect(stateLine({ ...cohort, applicationsOpenAt: future }, now)).toBe(
      "Applications opening soon",
    );
    expect(stateLine({ ...cohort, applicationsCloseAt: now }, now)).toBe("Applications closed");
  });

  it("counts down to the open date, then the start date", () => {
    const future = new Date("2026-12-01T00:00:00Z");
    expect(countdownTarget({ ...cohort, applicationsOpenAt: future }, now)?.label).toBe(
      "Applications open in",
    );
    expect(countdownTarget(cohort, now)?.label).toBe("Class starts in");
    expect(countdownTarget({ ...cohort, startDate: null }, now)).toBeNull();
  });
});

describe("links from the database", () => {
  it("allows only http(s)", () => {
    expect(safeUrl("https://example.com")).toBe("https://example.com");
    expect(safeUrl("javascript:alert(1)")).toBeNull();
    expect(safeUrl("not a url")).toBeNull();
  });

  it("allows only site files and public Supabase images", () => {
    const stored = "https://abc.supabase.co/storage/v1/object/public/public/a.png";
    expect(safeImage(stored)).toBe(stored);
    expect(safeImage("/team/a.png")).toBe("/team/a.png");
    expect(safeImage("//evil.example/a.png")).toBeNull();
    expect(safeImage("https://evil.example/a.png")).toBeNull();
    expect(safeImage("https://abc.supabase.co/storage/v1/object/private/a.png")).toBeNull();
  });
});

describe("site copy", () => {
  it("keeps good edits and defaults bad or missing fields", () => {
    const copy = parseSiteCopy({ statsHeading: "By the numbers", flow: "oops" });
    expect(copy.statsHeading).toBe("By the numbers");
    expect(copy.flow).toEqual(defaultSiteCopy.flow);
    expect(parseSiteCopy(null)).toEqual(defaultSiteCopy);
  });
});

describe("memory rate limiter", () => {
  it("blocks past the limit and resets after the window", () => {
    const allow = createMemoryLimiter(2, 1000);
    expect([allow("a", 0), allow("a", 1), allow("a", 2)]).toEqual([true, true, false]);
    expect(allow("b", 2)).toBe(true);
    expect(allow("a", 1000)).toBe(true);
  });
});
