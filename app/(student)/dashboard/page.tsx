import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ApplicationCard } from "@/components/apply/application-card";
import { AssignmentCards } from "@/components/assignments/assignment-cards";
import { EmptyState } from "@/components/brand/empty-state";
import { NextSession } from "@/components/schedule/next-session";
import { ScheduleNotice } from "@/components/schedule/notice";
import { PageLoading } from "@/components/site/page-loading";
import { canEdit, listMyApplications } from "@/lib/admissions/applications";
import { requireViewer } from "@/lib/auth/require-role";
import { listAssignmentsFor } from "@/lib/coursework/assignments";
import { getDb } from "@/lib/db/client";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

const notices: Record<string, string> = {
  applied: "Application submitted. Check your email for a copy of the confirmation.",
  updated: "Your application is updated.",
};

/** Next session, assignments, applications and prompts; the full dashboard is phase 10. */
async function Dashboard({ searchParams }: Pick<PageProps<"/dashboard">, "searchParams">) {
  const viewer = await requireViewer("/dashboard");
  const [applications, assignments] = await Promise.all([
    listMyApplications(getDb(), viewer.id),
    listAssignmentsFor(getDb(), viewer.id),
  ]);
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
      <NextSession userId={viewer.id} />
      {assignments.length > 0 && (
        <section className="mt-8">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-2xl font-bold">Assignments</h2>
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
      <ul className="mt-8 space-y-3">
        {prompts.map((prompt) => (
          <li key={prompt.title} className="rounded-2xl border border-purple bg-purple/10 p-5">
            <Link href="/settings/accounts" className="font-bold hover:text-green">
              {prompt.title} →
            </Link>
            <p className="text-muted">{prompt.why}</p>
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <EmptyState title="More coming soon">
          Your attendance and certificate progress will appear here.
        </EmptyState>
      </div>
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/dashboard">) {
  return (
    <div className="wrap max-w-3xl! pt-14">
      <Suspense fallback={<PageLoading />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
