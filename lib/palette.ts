/**
 * Which colour goes where (UI_PROMPT §2.5). The names are the site's Tailwind colours:
 * "yellow" is Light Beach and "orange" is Coral. Staff can choose cream, green, yellow,
 * orange or purple for a card; the other names only appear in rotations.
 */
export type Accent =
  "cream" | "green" | "yellow" | "orange" | "purple" | "purple-light" | "tide" | "charge";
export type Season = "fall" | "winter" | "spring" | "summer";

export const textAccent: Record<Accent, string> = {
  cream: "text-cream",
  green: "text-green",
  yellow: "text-yellow",
  orange: "text-orange",
  purple: "text-purple",
  "purple-light": "text-purple-light",
  tide: "text-brand-tide",
  charge: "text-brand-charge",
};

export const borderAccent: Record<Accent, string> = {
  cream: "border-cream",
  green: "border-green",
  yellow: "border-yellow",
  orange: "border-orange",
  purple: "border-purple",
  "purple-light": "border-purple-light",
  tide: "border-brand-tide",
  charge: "border-brand-charge",
};

/** Review, project, update, alumni and stat cards. */
export const CARD_COLORS: Accent[] = ["green", "purple", "tide", "orange", "yellow", "charge"];
export const AVATAR_RINGS: Accent[] = ["purple", "green", "yellow"];
export const MARQUEE_COLORS: Accent[] = ["green", "purple-light", "yellow", "orange", "tide"];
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
