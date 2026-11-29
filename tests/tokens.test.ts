/** UI_PROMPT §2: the palette matches the brand values, and text colours stay readable. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { emailColours } from "../lib/email/colors";
import { AVATAR_RINGS, CARD_COLORS, MARQUEE_COLORS } from "../lib/palette";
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

describe("colours come from tokens", () => {
  const files = ["app", "components"].flatMap((folder) =>
    readdirSync(folder, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => path.join(folder, file)),
  );

  it("has no hex colours in any page or component", () => {
    expect(files.length).toBeGreaterThan(80);
    const offenders = files.filter((file) =>
      /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/i.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("rotates through the colours the brand sheet asks for", () => {
    expect(CARD_COLORS).toEqual(["green", "purple", "tide", "orange", "yellow", "charge"]);
    expect(AVATAR_RINGS).toEqual(["purple", "green", "yellow"]);
    expect(MARQUEE_COLORS).toEqual(["green", "purple-light", "yellow", "orange", "tide"]);
  });
});

describe("icons and emails", () => {
  it("emails use the same values as the site's tokens", () => {
    expect(emailColours).toEqual({
      background: colour("--bg"),
      border: colour("--border"),
      text: colour("--text"),
      muted: colour("--text-muted"),
      green: colour("--sol-green"),
    });
  });

  it("the tab icon is the gradient mark, not the old leaf", () => {
    const icon = readFileSync("app/icon.svg", "utf8").toLowerCase();
    for (const name of ["--sol-purple", "--sol-green", "--bg"]) {
      expect(icon).toContain(colour(name));
    }
    const mark = readFileSync("public/brand/solana-mark.svg", "utf8");
    const shape = /\sd="([^"]+)"/.exec(mark)![1]!;
    expect(icon).toContain(shape.toLowerCase());
  });

  it("the Apple icon is a 180px PNG", () => {
    const png = readFileSync("app/apple-icon.png");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([180, 180]);
  });

  it("no old colour is left anywhere in the app's code", () => {
    const offenders = ["app", "components", "lib", "public"].flatMap((folder) =>
      readdirSync(folder, { recursive: true, encoding: "utf8" })
        .filter((file) => /\.(tsx?|css|svg)$/.test(file))
        .filter((file) =>
          /2ed38c|2fd38f|f4c430|f3c32c|e07a3a|d9763a|9b6bff|9cc8ff/i.test(
            readFileSync(path.join(folder, file), "utf8"),
          ),
        ),
    );
    expect(offenders).toEqual([]);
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
    "--tide",
    "--tide-light",
    "--charge",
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
