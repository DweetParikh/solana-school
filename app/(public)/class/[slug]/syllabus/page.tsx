import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/site/page-loading";
import { SyllabusView } from "@/components/site/syllabus-view";
import { getSite, getSyllabus } from "@/lib/data/public";

export async function generateStaticParams() {
  const { cohorts } = await getSite();
  return cohorts.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps<"/class/[slug]/syllabus">): Promise<Metadata> {
  const { slug } = await params;
  const { cohorts } = await getSite();
  const name = cohorts.find((c) => c.slug === slug)?.name;
  return { title: name ? `${name} syllabus` : "Class not found" };
}

async function CohortSyllabus({ params }: Pick<PageProps<"/class/[slug]/syllabus">, "params">) {
  const { slug } = await params;
  const { cohorts } = await getSite();
  const cohort = cohorts.find((c) => c.slug === slug);
  if (!cohort) notFound();
  return <SyllabusView cohortName={cohort.name} items={await getSyllabus(cohort.id)} />;
}

export default function Page({ params }: PageProps<"/class/[slug]/syllabus">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <CohortSyllabus params={params} />
    </Suspense>
  );
}
