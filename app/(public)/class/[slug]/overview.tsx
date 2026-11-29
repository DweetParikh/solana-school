import { EmptyState } from "@/components/brand/empty-state";
import { Marquee } from "@/components/brand/marquee";
import { PillButton } from "@/components/brand/pill-button";
import { SessionCard } from "@/components/brand/session-card";
import { ClassFlow } from "@/components/site/class-flow";
import { CohortHero } from "@/components/site/cohort-hero";
import { HeroActions } from "@/components/site/hero-actions";
import { Section } from "@/components/site/section";
import { StatsGrid } from "@/components/site/stats-grid";
import { TeamGroups } from "@/components/site/team-groups";
import { getSessions, getSyllabus, getTeam, type SiteCohort } from "@/lib/data/public";
import { formatSchedule } from "@/lib/format";
import type { SiteCopy } from "@/lib/site-copy";

/** An upcoming or running cohort. */
export async function Overview({ cohort, copy }: { cohort: SiteCohort; copy: SiteCopy }) {
  const [syllabus, sessions, team] = await Promise.all([
    getSyllabus(cohort.id),
    getSessions(cohort.id),
    getTeam(cohort.id),
  ]);
  const schedule = formatSchedule(cohort);

  return (
    <>
      <div data-season={cohort.theme.season}>
        <CohortHero cohort={cohort} />
        <Marquee phrases={cohort.marqueePhrases} />
      </div>

      {cohort.stats.length > 0 && (
        <Section title="Overview" intro={schedule || undefined}>
          <StatsGrid stats={cohort.stats} note={cohort.hero.statsNote} />
        </Section>
      )}

      <Section title={copy.flowHeading} intro={copy.flowIntro}>
        <ClassFlow steps={copy.flow} />
      </Section>

      <Section title="Syllabus">
        {syllabus.length > 0 ? (
          <>
            <ol className="space-y-3">
              {syllabus.map((item) => (
                <li key={item.id} className="flex gap-4 text-lg">
                  <span className="w-20 shrink-0 font-mono text-sm leading-7 text-green">
                    Week {item.week}
                  </span>
                  {item.title}
                </li>
              ))}
            </ol>
            <div className="mt-8">
              <PillButton href={`/class/${cohort.slug}/syllabus`} variant="secondary">
                Full syllabus →
              </PillButton>
            </div>
          </>
        ) : (
          <EmptyState title="Syllabus coming soon" />
        )}
      </Section>

      <Section title="Schedule">
        {sessions.length > 0 ? (
          <>
            <ul className="space-y-3">
              {sessions.map((session) => (
                <li key={session.id}>
                  <SessionCard
                    title={session.title}
                    week={session.week}
                    startsAt={session.startsAt.toISOString()}
                    durationMin={session.durationMin}
                    isDemoDay={session.isDemoDay}
                  />
                </li>
              ))}
            </ul>
            <div className="mt-8">
              <PillButton href={`/schedule?cohort=${cohort.slug}`} variant="secondary">
                Students: join and check in →
              </PillButton>
            </div>
          </>
        ) : (
          <EmptyState title="Dates coming soon">
            The session schedule will be announced here and on Discord.
          </EmptyState>
        )}
      </Section>

      {team.length > 0 && (
        <div className="wrap pt-20">
          <h2 className="sr-only">Team</h2>
          <TeamGroups members={team} />
        </div>
      )}

      <Section title="Join the class">
        <HeroActions cohort={cohort} />
      </Section>
    </>
  );
}
