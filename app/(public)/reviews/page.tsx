import type { Metadata } from "next";
import { Suspense } from "react";
import { Marquee } from "@/components/brand/marquee";
import { PillButton } from "@/components/brand/pill-button";
import { ReviewWall } from "@/components/brand/review-wall";
import { CohortFilter } from "@/components/site/cohort-filter";
import { PageHero } from "@/components/site/page-hero";
import { PageLoading } from "@/components/site/page-loading";
import { getReviews, getSite } from "@/lib/data/public";

export const metadata: Metadata = { title: "Reviews" };

async function Wall({ searchParams }: Pick<PageProps<"/reviews">, "searchParams">) {
  const { cohort: requested } = await searchParams;
  const { cohorts } = await getSite();
  const options = cohorts.filter((c) => c.status !== "upcoming");
  const selected = options.find((c) => c.slug === requested);
  const reviews = await getReviews(selected ? { cohortId: selected.id } : undefined);

  return (
    <>
      <CohortFilter
        basePath="/reviews"
        label="Filter reviews by class"
        selected={selected?.slug ?? null}
        options={[
          { slug: null, label: "All" },
          ...options.map((c) => ({ slug: c.slug, label: c.name })),
        ]}
      />
      <div className="mt-10">
        <ReviewWall reviews={reviews} />
      </div>
    </>
  );
}

export default async function Page({ searchParams }: PageProps<"/reviews">) {
  const { copy, current } = await getSite();
  return (
    <>
      <PageHero
        tag={copy.reviewsTag}
        headline={copy.reviewsHeadline}
        highlight={copy.reviewsHighlight}
        subtext={copy.reviewsSubtext}
      >
        <PillButton href="/dashboard/review">{copy.reviewsButton} →</PillButton>
        <p className="mt-3 text-sm text-muted">Alumni can post a review after signing in.</p>
      </PageHero>
      <Marquee phrases={current?.marqueePhrases ?? []} />
      <div className="wrap pt-14">
        <h2 className="sr-only">All reviews</h2>
        <Suspense fallback={<PageLoading />}>
          <Wall searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
