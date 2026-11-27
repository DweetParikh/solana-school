import type { Metadata } from "next";
import { SyllabusView } from "@/components/site/syllabus-view";
import { getSite, getSyllabus } from "@/lib/data/public";

export const metadata: Metadata = { title: "Syllabus" };

export default async function Page() {
  const { current } = await getSite();
  const items = current ? await getSyllabus(current.id) : [];
  return <SyllabusView cohortName={current?.name ?? "Solana School"} items={items} />;
}
