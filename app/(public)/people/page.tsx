import type { Metadata } from "next";
import { Suspense } from "react";
import { AlumniCard } from "@/components/brand/alumni-card";
import { EmptyState } from "@/components/brand/empty-state";
import { Marquee } from "@/components/brand/marquee";
import { CohortFilter } from "@/components/site/cohort-filter";
import { PageHero } from "@/components/site/page-hero";
import { PageLoading } from "@/components/site/page-loading";
import { ProjectGrid } from "@/components/site/project-grid";
import { Section } from "@/components/site/section";
import { TeamGroups } from "@/components/site/team-groups";
import { getAlumniList, getProjects, getSite, getTeam } from "@/lib/data/public";
import { safeImage } from "@/lib/urls";

export const metadata: Metadata = { title: "People" };

async function Team({ searchParams }: Pick<PageProps<"/people">, "searchParams">) {
  const { cohort: requested } = await searchParams;
  const { cohorts, current } = await getSite();
  const selected = cohorts.find((c) => c.slug === requested) ?? current;
  const members = await getTeam(selected?.id ?? null);

  return (
    <>
      <CohortFilter
        basePath="/people"
        label="Choose a class"
        selected={selected?.slug ?? null}
        options={cohorts.map((c) => ({ slug: c.slug, label: c.name }))}
      />
      <div className="mt-12">
        {members.length > 0 ? (
          <TeamGroups members={members} />
        ) : (
          <EmptyState title="Team to be announced" />
        )}
      </div>
    </>
  );
}

export default async function Page({ searchParams }: PageProps<"/people">) {
  const [{ cohorts, current, copy }, alumni, winners] = await Promise.all([
    getSite(),
    getAlumniList(),
    getProjects({ winnersOnly: true }),
  ]);
  const winningCohorts = cohorts.filter((c) => winners.some((p) => p.cohortId === c.id));

  return (
    <>
      <PageHero
        tag={copy.peopleTag}
        headline={copy.peopleHeadline}
        highlight={copy.peopleHighlight}
      />
      <Marquee phrases={current?.marqueePhrases ?? []} />

      <div className="wrap pt-14">
        <h2 className="sr-only">{copy.teamHeading}</h2>
        <Suspense fallback={<PageLoading />}>
          <Team searchParams={searchParams} />
        </Suspense>
      </div>

      <Section title="Alumni" intro="Where are they now?">
        {alumni.length > 0 ? (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {alumni.map((person, i) => (
              <li key={person.handle}>
                <AlumniCard
                  index={i}
                  alumnus={{ ...person, photoUrl: safeImage(person.photoUrl) }}
                />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Directory coming soon">Alumni profiles will appear here.</EmptyState>
        )}
      </Section>

      <Section title="Past winners">
        {winningCohorts.length > 0 ? (
          <div className="space-y-12">
            {winningCohorts.map((cohort) => (
              <div key={cohort.id}>
                <h3 className="mb-5 font-mono text-sm tracking-[0.2em] text-green uppercase">
                  {cohort.name}
                </h3>
                <ProjectGrid projects={winners.filter((p) => p.cohortId === cohort.id)} />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No winners yet">Demo Day winners will be listed here.</EmptyState>
        )}
      </Section>
    </>
  );
}
