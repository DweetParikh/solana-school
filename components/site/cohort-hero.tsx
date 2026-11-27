import { CountdownTimer } from "@/components/brand/countdown-timer";
import { DisplayHeadline } from "@/components/brand/display-headline";
import { SeasonStickers } from "@/components/brand/season-stickers";
import { TagLabel } from "@/components/brand/tag-label";
import { WaitlistForm } from "@/components/brand/waitlist-form";
import { joinWaitlist } from "@/app/(public)/actions";
import type { SiteCohort } from "@/lib/data/public";
import { HeroActions } from "./hero-actions";

/** The Winter-mockup hero, for upcoming and current cohorts. */
export function CohortHero({ cohort }: { cohort: SiteCohort }) {
  const { hero } = cohort;
  return (
    <div className="wrap grid items-center gap-8 pt-14 pb-12 lg:grid-cols-[1.05fr_0.95fr]">
      <div className="min-w-0">
        <TagLabel>{hero.tag}</TagLabel>
        <DisplayHeadline text={hero.headline} highlight={hero.highlight} className="mt-7 mb-6" />
        <p className="mb-3.5 font-mono text-[13px] tracking-[0.22em] text-yellow uppercase">
          {cohort.stateLine}
        </p>
        {hero.subtext && (
          <p className="max-w-xl text-lg text-muted sm:text-[22px]">{hero.subtext}</p>
        )}
        <div className="mt-8">
          <HeroActions cohort={cohort} />
        </div>
        {cohort.countdown && (
          <div className="mt-10">
            <CountdownTimer target={cohort.countdown.iso} label={cohort.countdown.label} />
          </div>
        )}
        {(cohort.status === "upcoming" || cohort.status === "applications_open") && (
          <div className="mt-10">
            <WaitlistForm action={joinWaitlist} cohortId={cohort.id} />
          </div>
        )}
      </div>
      <SeasonStickers season={cohort.theme.season} label={hero.blobLabel} />
    </div>
  );
}
