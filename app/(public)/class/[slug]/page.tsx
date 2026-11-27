import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/site/page-loading";
import { getSite } from "@/lib/data/public";
import { Overview } from "./overview";
import { Showcase } from "./showcase";

export async function generateStaticParams() {
  const { cohorts } = await getSite();
  return cohorts.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/class/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { cohorts } = await getSite();
  return { title: cohorts.find((c) => c.slug === slug)?.name ?? "Class not found" };
}

async function CohortPage({ params }: Pick<PageProps<"/class/[slug]">, "params">) {
  const { slug } = await params;
  const { cohorts, copy } = await getSite();
  const cohort = cohorts.find((c) => c.slug === slug);
  if (!cohort) notFound();

  return cohort.status === "completed" ? (
    <Showcase cohort={cohort} statsHeading={copy.statsHeading} />
  ) : (
    <Overview cohort={cohort} copy={copy} />
  );
}

export default function Page({ params }: PageProps<"/class/[slug]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <CohortPage params={params} />
    </Suspense>
  );
}
