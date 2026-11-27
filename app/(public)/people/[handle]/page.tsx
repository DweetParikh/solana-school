import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/brand/avatar";
import { Markdown } from "@/components/site/markdown";
import { PageLoading } from "@/components/site/page-loading";
import { ProjectGrid } from "@/components/site/project-grid";
import { getAlumniProfile } from "@/lib/data/public";
import { safeImage, safeUrl } from "@/lib/urls";

export async function generateMetadata({
  params,
}: PageProps<"/people/[handle]">): Promise<Metadata> {
  const person = await getAlumniProfile((await params).handle);
  return person
    ? { title: person.name, description: person.headline || undefined }
    : { title: "Profile not found" };
}

async function Profile({ params }: Pick<PageProps<"/people/[handle]">, "params">) {
  const person = await getAlumniProfile((await params).handle);
  if (!person) notFound();
  const now = [person.currentRole, person.currentCompanyOrProject].filter(Boolean).join(" · ");

  return (
    <div className="wrap pt-14">
      <Link href="/people" className="font-mono text-xs tracking-[0.15em] text-muted uppercase">
        ← People
      </Link>
      <div className="mt-8 flex flex-col items-start gap-6 sm:flex-row sm:items-center">
        <Avatar name={person.name} src={safeImage(person.photoUrl)} size={112} />
        <div>
          <h1 className="font-display text-5xl leading-none uppercase">{person.name}</h1>
          {person.headline && <p className="mt-2 text-lg text-muted">{person.headline}</p>}
          {now && <p className="mt-1">{now}</p>}
          <p className="mt-2 font-mono text-xs text-green">{person.cohorts.join(" · ")}</p>
        </div>
      </div>
      {person.bio && <Markdown className="mt-8 max-w-2xl text-lg">{person.bio}</Markdown>}
      <ul className="mt-6 flex flex-wrap gap-3">
        {person.links
          .filter((link) => safeUrl(link.url))
          .map((link) => (
            <li key={link.url}>
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-full border-2 border-line px-4 py-1.5 font-mono text-xs uppercase hover:border-green hover:text-green"
              >
                {link.label}
              </a>
            </li>
          ))}
      </ul>

      {person.projects.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-6 font-display text-3xl uppercase">Demo Day</h2>
          <ProjectGrid projects={person.projects} />
        </section>
      )}
      {person.badges.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-6 font-display text-3xl uppercase">Badges</h2>
          <ul className="flex flex-wrap gap-4">
            {person.badges.map((badge) => (
              <li key={badge.name} className="rounded-xl border border-line bg-bg-raised p-4">
                <b className="block">{badge.name}</b>
                <span className="text-sm text-muted">{badge.description}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default function Page({ params }: PageProps<"/people/[handle]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Profile params={params} />
    </Suspense>
  );
}
