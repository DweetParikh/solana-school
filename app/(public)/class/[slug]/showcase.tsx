import { EmptyState } from "@/components/brand/empty-state";
import { Marquee } from "@/components/brand/marquee";
import { PillButton } from "@/components/brand/pill-button";
import { SeasonStickers } from "@/components/brand/season-stickers";
import { PageHero } from "@/components/site/page-hero";
import { ProjectGrid } from "@/components/site/project-grid";
import { Section } from "@/components/site/section";
import { StatsGrid } from "@/components/site/stats-grid";
import { getProjects, getSyllabus, type SiteCohort } from "@/lib/data/public";
import { formatSchedule } from "@/lib/format";

/** A finished cohort: the Fall mockup. */
export async function Showcase({
  cohort,
  statsHeading,
}: {
  cohort: SiteCohort;
  statsHeading: string;
}) {
  const [projects, syllabus] = await Promise.all([
    getProjects({ cohortId: cohort.id }),
    getSyllabus(cohort.id),
  ]);
  const winners = projects.filter((p) => p.placement !== "none");

  return (
    <>
      <div data-season={cohort.theme.season}>
        <PageHero
          tag={cohort.hero.tag}
          headline={cohort.hero.headline}
          highlight={cohort.hero.highlight}
          subtext={formatSchedule(cohort)}
          aside={<SeasonStickers season={cohort.theme.season} variant="corner" />}
        />
        <Marquee phrases={cohort.marqueePhrases} />
      </div>

      {cohort.stats.length > 0 && (
        <Section title={statsHeading}>
          <StatsGrid stats={cohort.stats} note={cohort.hero.statsNote} />
        </Section>
      )}

      <Section title="Demo Day winners" id="winners">
        {winners.length > 0 ? (
          <ProjectGrid projects={winners} />
        ) : (
          <EmptyState title="To be announced">Winners will be posted here.</EmptyState>
        )}
      </Section>

      <Section title="Everything we shipped">
        {projects.length > 0 ? (
          <ProjectGrid projects={projects} />
        ) : (
          <EmptyState title="Projects coming soon">
            Demo Day projects will appear here once they&apos;re published.
          </EmptyState>
        )}
      </Section>

      {syllabus.length > 0 && (
        <Section title="The curriculum">
          <ol className="grid gap-x-16 md:grid-cols-2">
            {syllabus.map((item, i) => (
              <li
                key={item.id}
                className="flex items-baseline gap-4 border-b-2 border-dashed border-line py-4 text-lg font-bold"
              >
                <span aria-hidden="true" className="font-mono text-sm text-green">
                  {String(i + 1).padStart(2, "0")}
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
        </Section>
      )}
    </>
  );
}
