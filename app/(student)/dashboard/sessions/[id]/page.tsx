import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { LocalTime } from "@/components/brand/local-time";
import { StatusChip } from "@/components/brand/status-chip";
import { PageLoading } from "@/components/site/page-loading";
import { requireViewer } from "@/lib/auth/require-role";
import { getArchiveSession } from "@/lib/coursework/materials";
import { getDb } from "@/lib/db/client";
import { liveWindow } from "@/lib/schedule/time";
import { safeUrl } from "@/lib/urls";

export const metadata: Metadata = { title: "Session", robots: { index: false } };

const kinds = { slides: "Slides", code: "Code", link: "Link", file: "File" };
const open = "inline-block text-sm font-bold underline hover:text-green";

async function Session({ params }: Pick<PageProps<"/dashboard/sessions/[id]">, "params">) {
  const { id } = await params;
  const viewer = await requireViewer(`/dashboard/sessions/${encodeURIComponent(id)}`);
  const session = z.uuid().safeParse(id).success
    ? await getArchiveSession(getDb(), viewer.id, id)
    : null;
  if (!session) notFound();
  const finished = liveWindow(session).closes < new Date();

  return (
    <>
      <p>
        <Link href="/dashboard/sessions" className="text-sm underline hover:text-green">
          ← All sessions
        </Link>
      </p>
      <h1 className="mt-3 text-4xl font-bold">{session.title}</h1>
      <p className="mt-2 text-muted">
        {session.cohort} · week {session.week} · <LocalTime iso={session.startsAt.toISOString()} />{" "}
        · {session.durationMin} min
        {session.isDemoDay && <span className="text-yellow"> · Demo Day</span>}
      </p>
      {session.summary && <p className="mt-4 whitespace-pre-wrap">{session.summary}</p>}

      {session.role === "student" && (
        <p className="mt-5 flex flex-wrap items-center gap-3">
          <b>Your attendance:</b>
          {session.attendance ? (
            <StatusChip status={session.attendance} />
          ) : (
            <span className="text-muted">
              {finished ? "No mark, so it counts as missed" : "Not marked yet"}
            </span>
          )}
        </p>
      )}

      <section className="mt-8">
        <h2 className="text-2xl font-bold">Materials</h2>
        {session.materials.length === 0 ? (
          <p className="mt-2 text-muted">Nothing has been shared for this session yet.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {session.materials.map((material) => (
              <li
                key={material.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-bg-raised p-4"
              >
                <span className="min-w-0">
                  <span className="block font-mono text-[11px] tracking-[0.15em] text-muted uppercase">
                    {kinds[material.kind]}
                  </span>
                  <b className="break-words">{material.title}</b>
                </span>
                {material.isFile ? (
                  // A plain link: the permission check happens when it's followed.
                  <a href={`/dashboard/sessions/materials/${material.id}`} className={open}>
                    Download<span className="sr-only"> {material.title}</span>
                  </a>
                ) : (
                  safeUrl(material.url) && (
                    <a
                      href={material.url!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={open}
                    >
                      Open<span className="sr-only"> {material.title}</span>
                    </a>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function Page({ params }: PageProps<"/dashboard/sessions/[id]">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Session params={params} />
    </Suspense>
  );
}
