export type Accent = "cream" | "green" | "yellow" | "orange" | "purple";
export type Season = "fall" | "winter" | "spring" | "summer";

export const textAccent: Record<Accent, string> = {
  cream: "text-cream",
  green: "text-green",
  yellow: "text-yellow",
  orange: "text-orange",
  purple: "text-purple",
};

export const borderAccent: Record<Accent, string> = {
  cream: "border-cream",
  green: "border-green",
  yellow: "border-yellow",
  orange: "border-orange",
  purple: "border-purple",
};

/** Rotation orders taken from the mockups. */
export const REVIEW_BORDERS: Accent[] = ["green", "yellow", "orange", "purple"];
export const AVATAR_RINGS: Accent[] = ["purple", "green", "yellow", "orange"];
export const MARQUEE_COLORS: Accent[] = ["purple", "green", "yellow", "orange"];
export const STAT_BORDERS: Accent[] = ["cream", "green", "yellow", "purple"];
export const STAT_NUMBERS: Accent[] = ["cream", "green", "orange", "purple"];
export const TILTS = ["-rotate-[1.2deg]", "rotate-[0.9deg]", "-rotate-[0.6deg]", "rotate-[1.3deg]"];

export const cycle = <T>(list: readonly T[], index: number): T => list[index % list.length]!;

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}
