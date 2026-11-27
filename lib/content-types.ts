/** Shapes of the jsonb columns. The seed and (later) the admin editors validate against these. */
import { z } from "zod";

const accent = z.enum(["cream", "green", "yellow", "orange", "purple"]);

export const cohortTheme = z.object({
  season: z.enum(["fall", "winter", "spring", "summer"]),
});

export const cohortStat = z.object({
  value: z.string(),
  label: z.string(),
  color: accent.optional(),
});

export const cohortHero = z.object({
  tag: z.string(),
  /** "\n" forces a line break. */
  headline: z.string(),
  highlight: z.string().optional(),
  subtext: z.string().optional(),
  stateLine: z.string().optional(),
  /** Apply button label while applications are closed. */
  applyClosedLabel: z.string().optional(),
  applyOpenLabel: z.string().optional(),
  discordLabel: z.string().optional(),
  blobLabel: z.string().optional(),
  /** Caveat under the stat cards, e.g. "Format based on Fall 2026." */
  statsNote: z.string().optional(),
});

export const linkItem = z.object({ label: z.string(), url: z.url() });

export type CohortTheme = z.infer<typeof cohortTheme>;
export type CohortStat = z.infer<typeof cohortStat>;
export type CohortHero = z.infer<typeof cohortHero>;
export type LinkItem = z.infer<typeof linkItem>;
