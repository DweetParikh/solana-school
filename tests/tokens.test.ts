/** UI_PROMPT §2: the palette matches the brand values, and text colours stay readable. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast, mix, parseTokens } from "../lib/tokens";

const css = readFileSync("app/globals.css", "utf8");
const tokens = parseTokens(css);
const colour = (name: string) => {
  const value = tokens.get(name);
  if (!value) throw new Error(`No token ${name}`);
  return value;
};

describe("brand tokens", () => {
  it.each(
    Object.entries({
      "--sol-green": "#14f195",
      "--sol-green-alt": "#00d18c",
      "--sol-green-light": "#89f8ca",
      "--sol-green-dark": "#0a794b",
      "--sol-purple": "#9945ff",
      "--sol-purple-light": "#c5a5f9",
      "--sol-purple-dark": "#46287b",
      "--tide": "#00daff",
      "--tide-light": "#80ecff",
      "--sky": "#0075ff",
      "--charge": "#ff40c0",
      "--coral": "#ff623a",
      "--coral-dark": "#80311d",
      "--beach-light": "#e8f180",
      "--kelp-light": "#acff9b",
      "--web-orange": "#ff754a",
      "--bg": "#0e0e10",
      "--bg-raised": "#17171a",
      "--bg-sunken": "#000000",
      "--border": "#2a2a2f",
      "--text": "#f5f3ee",
      "--text-muted": "#a8a8b3",
      "--text-subtle": "#6e6e7a",
    }),
  )("%s is the brand value", (name, value) => expect(colour(name)).toBe(value));

  it("no longer defines the old approximate colours", () => {
    expect(css.toLowerCase()).not.toMatch(/2ed38c|f4c430|e07a3a|9b6bff|9cc8ff/);
  });
});

describe("contrast (WCAG AA, 4.5:1)", () => {
  const surfaces = ["--bg", "--bg-raised", "--bg-sunken"];
  const text = [
    "--text",
    "--text-muted",
    "--sol-green",
    "--sol-purple-light",
    "--beach-light",
    "--coral",
    "--tide-light",
  ];

  it.each(text)("%s is readable on every surface", (name) => {
    for (const surface of surfaces) {
      expect(contrast(colour(name), colour(surface)), surface).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("the lifted subtle grey passes, though the raw token doesn't", () => {
    // Keep this share in step with --color-dim.
    expect(css).toContain("--color-dim: color-mix(in srgb, var(--text-muted) 55%,");
    const dim = mix(colour("--text-muted"), 0.55, colour("--text-subtle"));
    for (const surface of surfaces) {
      expect(contrast(dim, colour(surface)), surface).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(colour("--text-subtle"), colour("--bg"))).toBeLessThan(4.5);
  });

  it("dark text reads on green and Light Beach, where white doesn't", () => {
    for (const fill of ["--sol-green", "--beach-light"]) {
      expect(contrast(colour("--bg"), colour(fill))).toBeGreaterThanOrEqual(4.5);
      expect(contrast("#ffffff", colour(fill))).toBeLessThan(4.5);
    }
  });

  it("small purple text needs the light shade", () => {
    expect(contrast(colour("--sol-purple"), colour("--bg"))).toBeLessThan(4.5);
    expect(
      contrast(colour("--sol-purple-light"), colour("--sol-purple-dark")),
    ).toBeGreaterThanOrEqual(4.5);
  });
});
