/** Shows validated form data with the same components the public site uses. */
import { AlumniCard } from "@/components/brand/alumni-card";
import { Marquee } from "@/components/brand/marquee";
import { ProjectCard } from "@/components/brand/project-card";
import { ReviewCard } from "@/components/brand/review-card";
import { TeamCard } from "@/components/brand/team-card";
import { ClassFlow } from "@/components/site/class-flow";
import { CohortHero } from "@/components/site/cohort-hero";
import { Markdown } from "@/components/site/markdown";
import { StatsGrid } from "@/components/site/stats-grid";
import { SyllabusView } from "@/components/site/syllabus-view";
import { cohortColumns, type CohortInput } from "@/lib/admin/resources/classes";
import { applicationsAreOpen, countdownTarget, stateLine } from "@/lib/cohort-state";
import type { SiteCohort } from "@/lib/data/public";
import { parseSiteCopy } from "@/lib/site-copy";
import { safeImage, safeUrl } from "@/lib/urls";

/* The data was validated by the resource's own schema, which fixes these shapes. */
/* eslint-disable @typescript-eslint/no-explicit-any */

export function Preview({ resourceKey, data }: { resourceKey: string; data: any }) {
  switch (resourceKey) {
    case "cohorts": {
      const columns = cohortColumns(data as CohortInput);
      const now = new Date();
      const cohort = {
        id: "00000000-0000-4000-8000-000000000000",
        ...columns,
        applyOpen: applicationsAreOpen(columns, now),
        stateLine: stateLine(columns, now, columns.hero.stateLine),
        countdown: countdownTarget(columns, now),
      } as unknown as SiteCohort;
      return (
        <>
          <CohortHero cohort={cohort} />
          <Marquee phrases={columns.marqueePhrases} />
          <div className="wrap py-10">
            <StatsGrid stats={columns.stats} note={columns.hero.statsNote} />
          </div>
        </>
      );
    }
    case "homepage": {
      const copy = parseSiteCopy(
        Object.fromEntries(Object.entries(data).filter(([, value]) => value !== "")),
      );
      return (
        <div className="space-y-8 p-6">
          <dl className="grid gap-3 sm:grid-cols-2">
            {Object.entries(copy).map(
              ([key, value]) =>
                typeof value === "string" && (
                  <div key={key}>
                    <dt className="font-mono text-xs text-muted">{key}</dt>
                    <dd className="whitespace-pre-line">{value}</dd>
                  </div>
                ),
            )}
          </dl>
          <ClassFlow steps={copy.flow} />
        </div>
      );
    }
    case "updates":
      return (
        <article className="p-6">
          <h2 className="font-display text-5xl uppercase">{data.title}</h2>
          <p className="mt-3 text-muted">{data.excerpt}</p>
          <Markdown className="mt-6 text-lg">{data.body}</Markdown>
        </article>
      );
    case "faq":
      return (
        <div className="p-6">
          <h2 className="mb-3 text-lg font-bold">{data.question}</h2>
          <Markdown>{data.answer}</Markdown>
        </div>
      );
    case "syllabus":
      return (
        <div className="pb-8">
          <SyllabusView cohortName="Preview" items={[{ ...data, id: "preview" }]} />
        </div>
      );
    case "team":
      return (
        <div className="p-6">
          <TeamCard
            name={data.name}
            roleLine={data.roleLine}
            bio={data.bio}
            ring={data.ringColor}
            photoUrl={safeImage(data.photoUrl)}
            highlight
          />
        </div>
      );
    case "alumni":
      return (
        <div className="max-w-md space-y-4 p-6">
          <AlumniCard
            alumnus={{
              handle: data.handle,
              name: data.name,
              headline: data.headline,
              cohorts: [],
              photoUrl: safeImage(data.photoUrl),
            }}
          />
          <Markdown>{data.bio}</Markdown>
        </div>
      );
    case "showcase":
      return (
        <div className="max-w-md p-6">
          <ProjectCard
            project={{
              title: data.title,
              tagline: data.tagline,
              builders: data.members,
              imageUrl: safeImage(data.imageUrl),
              placement: data.placement,
              colosseum: data.colosseum,
              links: [
                ["GitHub", data.githubUrl],
                ["Demo", data.liveUrl],
                ["Video", data.videoUrl],
              ].flatMap(([label, url]) => (safeUrl(url) ? [{ label, url }] : [])),
            }}
          />
          <Markdown className="mt-6">{data.description}</Markdown>
        </div>
      );
    case "reviews":
      return (
        <div className="max-w-md p-6">
          <ReviewCard review={{ ...data, id: "preview" }} />
        </div>
      );
    case "social":
      return (
        <p className="p-6">
          {data.platform}: <span className="break-all">{data.url}</span>
        </p>
      );
    default:
      return null;
  }
}
