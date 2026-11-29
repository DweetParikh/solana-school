/**
 * Page copy that isn't tied to one cohort. It lives in `site_settings` under "site_copy"
 * so it can be edited without code; these defaults seed it and fill any missing key.
 */
import { z } from "zod";

const text = (value: string) => z.string().default(value);

const flowStep = z.object({
  title: z.string(),
  when: z.string(),
  description: z.string(),
  pill: z.string().optional(),
});

export const siteCopySchema = z.object({
  flowHeading: text("How class works"),
  flowIntro: text("By the end, you won't just have code that runs. You'll understand why it runs."),
  flow: z.array(flowStep).default([
    {
      title: "Learn concept",
      when: "live in class",
      description: "Concepts taught and built live, together.",
    },
    {
      title: "Solo challenge",
      when: "between sessions",
      description: "Take a challenge home and push as far as you can.",
    },
    {
      title: "Debug together",
      when: "back in class",
      description: "Bring your blockers and we untangle them as a group.",
    },
    {
      title: "Ideate",
      when: "your project",
      description: "Shape the idea you'll build for Demo Day.",
    },
    {
      title: "Demo Day",
      when: "submit on the final day",
      pill: "→ Colosseum",
      description: "Enter your project, practice presenting and get ready for Colosseum.",
    },
  ]),
  statsHeading: text("The class in numbers"),
  updatesHeading: text("Latest updates"),
  featuredReviewsHeading: text("Builders say things"),
  teamHeading: text("Meet the team"),
  ctaApply: text("Apply for the next class"),
  ctaApplyButton: text("Apply now"),
  ctaDiscord: text("Hang out with us"),
  ctaDiscordButton: text("Join Discord"),
  ctaPast: text("See what past classes built"),
  ctaPastButton: text("Explore past classes"),
  reviewsTag: text("Solana School · Reviews"),
  reviewsHeadline: text("Builders\nsay things"),
  reviewsHighlight: text("things"),
  reviewsSubtext: text("Unfiltered words from people who came curious and left shipping."),
  reviewsButton: text("Share your review"),
  peopleTag: text("Solana School · People"),
  peopleHeadline: text("The people\nbehind the\nclass"),
  peopleHighlight: text("class"),
  footerHeading: text("Come curious.\nLeave shipping."),
  footerText: text("Questions any time on Discord · see you in class!"),
  footerTagline: text("Hands-on Solana developer classes by Solana Foundation."),
});

export type SiteCopy = z.infer<typeof siteCopySchema>;

export const defaultSiteCopy: SiteCopy = siteCopySchema.parse({});

/** The label after the logo. Never set means the default; saved empty means hidden. */
export const headerSublabel = (value: unknown) => (typeof value === "string" ? value : "SCHOOL");

/** A bad edit to one field falls back to that field's default instead of breaking pages. */
export function parseSiteCopy(value: unknown): SiteCopy {
  if (typeof value !== "object" || value === null) return defaultSiteCopy;
  const fields = Object.entries(siteCopySchema.shape).map(([key, schema]) => {
    const result = schema.safeParse((value as Record<string, unknown>)[key]);
    return [key, result.success ? result.data : defaultSiteCopy[key as keyof SiteCopy]];
  });
  return Object.fromEntries(fields) as SiteCopy;
}
