import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ApplicationCard } from "@/components/apply/application-card";
import { AssignmentCards } from "@/components/assignments/assignment-cards";
import { EmptyState } from "@/components/brand/empty-state";
import { ClassProgress } from "@/components/dashboard/class-progress";
import { NextSession } from "@/components/schedule/next-session";
import { ScheduleNotice } from "@/components/schedule/notice";
import { PageLoading } from "@/components/site/page-loading";
import { canEdit, listMyApplications } from "@/lib/admissions/applications";
import { requireViewer } from "@/lib/auth/require-role";
import { listAssignmentsFor } from "@/lib/coursework/assignments";
import { myProgress } from "@/lib/coursework/progress";
import { getPosts } from "@/lib/data/public";
import { getDb } from "@/lib/db/client";
import { env } from "@/lib/env";
import { formatDate } from "@/lib/format";
import { leaderboard, myBadges } from "@/lib/rewards/leaderboard";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

const notices: Record<string, string> = {
  applied: "Application submitted. Check your email for a copy of the confirmation.",
  updated: "Your application is updated.",
};

const heading = "text-2xl font-bold";

/** SPEC §5.3. Apart from the public updates, everything here is the viewer's own. */
async function Dashboard({ searchParams }: Pick<PageProps<"/dashboard">, "searchParams">) {
  const viewer = await requireViewer("/dashboard");
  const db = getDb();
  const [applications, assignments, classes, badges, updates] = await Promise.all([
    listMyApplications(db, viewer.id),
    listAssignmentsFor(db, viewer.id),
    myProgress(db, viewer.id),
    myBadges(db, viewer.id),
    getPosts(3),
  ]);
  const ranks = await Promise.all(
    classes.map(async ({ place }) => {
      const rows = (await leaderboard(db, viewer.id, place.cohortId)) ?? [];
      const mine = rows.find((row) => row.isMe);
      return mine ? { rank: mine.rank, of: rows.length, points: mine.points } : undefined;
    }),
  );

  const todo = assignments.filter((a) => a.submissionStatus !== "approved");
  const { done, notice: scheduleNotice } = await searchParams;
  const notice = typeof done === "string" ? notices[done] : undefined;
  const now = new Date();
  const has = (provider: string) => viewer.accounts.some((a) => a.provider === provider);
  const prompts = [
    !has("github") && { title: "Connect GitHub", why: "You'll need it for assignments." },
    !has("solana") && { title: "Connect wallet", why: "You'll need it for certificates." },
  ].filter((prompt) => !!prompt);

  return (
    <>
      <h1 className="text-4xl font-bold">Hi, {viewer.name || "builder"}</h1>
      {notice && (
        <p role="status" className="mt-6 rounded-xl border border-green p-3 text-green">
          {notice}
        </p>
      )}
      <div className="mt-6 empty:hidden">
        <ScheduleNotice code={scheduleNotice} />
      </div>

      {prompts.length > 0 && (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {prompts.map((prompt) => (
            <li key={prompt.title} className="rounded-2xl border border-purple bg-purple/10 p-5">
              <Link href="/settings/accounts" className="font-bold hover:text-green">
                {prompt.title} →
              </Link>
              <p className="text-muted">{prompt.why}</p>
            </li>
          ))}
        </ul>
      )}

      {applications.length > 0 && (
        <ul className="mt-8 space-y-4">
          {applications.map(({ id, status, cohort }) => (
            <ApplicationCard
              key={id}
              cohortName={cohort.name}
              status={status}
              editable={canEdit(status, cohort, now)}
              hasGithub={has("github")}
              hasWallet={has("solana")}
              discordUrl={env.NEXT_PUBLIC_DISCORD_INVITE_URL}
            />
          ))}
        </ul>
      )}

      <NextSession userId={viewer.id} />

      {assignments.length > 0 && (
        <section className="mt-10">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
            <h2 className={heading}>Assignments due</h2>
            <Link href="/dashboard/assignments" className="text-sm underline hover:text-green">
              See all · {assignments.length - todo.length} of {assignments.length} approved
            </Link>
          </div>
          {todo.length > 0 ? (
            <AssignmentCards assignments={todo.slice(0, 4)} now={now} />
          ) : (
            <p className="text-muted">Everything published so far is approved.</p>
          )}
        </section>
      )}

      {classes.length > 0 && (
        <section className="mt-10 space-y-8">
          <h2 className={heading}>Your progress</h2>
          {classes.map((entry, i) => (
            <ClassProgress key={entry.place.cohortId} entry={entry} rank={ranks[i]} />
          ))}
        </section>
      )}

      {classes.length > 0 && (
        <section className="mt-10">
          <h2 className={heading}>Badges earned</h2>
          {badges.length > 0 ? (
            <ul className="mt-3 flex flex-wrap gap-3">
              {badges.map((badge) => (
                <li key={badge.id} className="rounded-xl border border-line bg-bg-raised p-4">
                  <b className="block">{badge.name}</b>
                  <span className="block text-sm text-muted">{badge.description}</span>
                  <span className="font-mono text-xs text-green">{badge.cohort}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-muted">None yet.</p>
          )}
        </section>
      )}

      {classes.length === 0 && applications.length === 0 && (
        <div className="mt-8">
          <EmptyState
            title="No class yet"
            action={
              <Link href="/apply" className="font-bold text-green underline">
                See how to apply →
              </Link>
            }
          >
            Once you have a place in a class, your progress appears here.
          </EmptyState>
        </div>
      )}

      {updates.length > 0 && (
        <section className="mt-10">
          <h2 className={heading}>Recent updates</h2>
          <ul className="mt-3 space-y-3">
            {updates.map((post) => (
              <li
                key={post.slug}
                className="rounded-xl border border-border-subtle bg-bg-raised p-4"
              >
                <Link href={`/updates/${post.slug}`} className="font-bold hover:text-green">
                  {post.title}
                </Link>
                <p className="text-sm text-muted">
                  {formatDate(post.date)}
                  {post.excerpt && ` · ${post.excerpt}`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}
