import { PillButton } from "@/components/brand/pill-button";
import type { SiteCohort } from "@/lib/data/public";
import { env } from "@/lib/env";

/** Apply (enabled only while applications are open) and the Discord button. */
export function HeroActions({ cohort }: { cohort: SiteCohort }) {
  return (
    <div className="flex flex-wrap gap-3.5">
      <PillButton href="/apply" disabled={!cohort.applyOpen}>
        {cohort.applyOpen
          ? (cohort.hero.applyOpenLabel ?? "Apply")
          : (cohort.hero.applyClosedLabel ?? "Applications closed")}
      </PillButton>
      <PillButton href={env.NEXT_PUBLIC_DISCORD_INVITE_URL} variant="secondary">
        {cohort.hero.discordLabel ?? "Get updates on Discord"}
      </PillButton>
    </div>
  );
}
