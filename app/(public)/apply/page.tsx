import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ApplicationForm } from "@/components/apply/application-form";
import { EmptyState } from "@/components/brand/empty-state";
import { PillButton } from "@/components/brand/pill-button";
import { LocalTime } from "@/components/brand/local-time";
import { PageLoading } from "@/components/site/page-loading";
import { canEdit, getMyApplication, openCohorts } from "@/lib/admissions/applications";
import { applicationFields, type ApplicationValues } from "@/lib/admissions/fields";
import { getCurrentViewer } from "@/lib/auth/require-role";
import { getDb } from "@/lib/db/client";
import { env } from "@/lib/env";
import { submitApplication } from "./actions";

export const metadata: Metadata = { title: "Apply" };

async function Apply() {
  // Whether applications are open depends on the time of this request.
  await connection();
  const db = getDb();
  const [cohort] = await openCohorts(db, new Date());

  if (!cohort) {
    return (
      <div className="mt-8">
        <EmptyState
          title="Applications are closed"
          action={<PillButton href="/">Join the waitlist</PillButton>}
        >
          Join the waitlist on the homepage and we&apos;ll email you when they open.
        </EmptyState>
      </div>
    );
  }

  const intro = (
    <p className="mt-3 text-lg text-muted">
      Applying to <b className="text-cream">{cohort.name}</b>.
      {cohort.applicationsCloseAt && (
        <>
          {" "}
          Applications close <LocalTime iso={cohort.applicationsCloseAt.toISOString()} />.
        </>
      )}
    </p>
  );

  const viewer = await getCurrentViewer();
  if (!viewer) {
    return (
      <>
        {intro}
        <div className="mt-8">
          <EmptyState
            title="Sign in to apply"
            action={<PillButton href="/login?callbackUrl=%2Fapply">Sign in</PillButton>}
          >
            You&apos;ll need a GitHub account linked. Signing in with GitHub does both.
          </EmptyState>
        </div>
      </>
    );
  }

  const existing = await getMyApplication(db, viewer.id, cohort.id);
  if (existing && !canEdit(existing.status, cohort, new Date())) {
    return (
      <>
        {intro}
        <div className="mt-8">
          <EmptyState
            title="Your application has a decision"
            action={<PillButton href="/dashboard">See it on your dashboard</PillButton>}
          />
        </div>
      </>
    );
  }

  const github = viewer.accounts.find((account) => account.provider === "github");
  if (!github) {
    return (
      <>
        {intro}
        <div className="mt-8">
          <EmptyState
            title="Link GitHub first"
            action={<PillButton href="/settings/accounts">Link my GitHub account</PillButton>}
          >
            Assignments are submitted on GitHub, so we need your account before you apply. Come back
            here once it&apos;s linked.
          </EmptyState>
        </div>
      </>
    );
  }

  const x = viewer.accounts.find((account) => account.provider === "twitter");
  const prefill: ApplicationValues = {
    name: viewer.name ?? "",
    email: viewer.email ?? "",
    xHandle: x?.username ?? "",
  };
  // Saved answers win over the suggestions.
  const values: ApplicationValues = existing
    ? Object.fromEntries(
        applicationFields.map(({ name, type }) => {
          const saved = existing.answers[name];
          if (type === "checkbox") return [name, saved === true];
          return [name, typeof saved === "string" ? saved : ""];
        }),
      )
    : prefill;
  const submitted = Boolean(existing && existing.status !== "draft");

  return (
    <>
      {intro}
      {submitted && (
        <p className="mt-6 rounded-xl border border-purple bg-purple/10 p-4">
          You&apos;ve already applied. You can change your answers until applications close.
        </p>
      )}
      <ApplicationForm
        action={submitApplication.bind(null, cohort.id)}
        values={values}
        githubUsername={github.username ?? "linked"}
        submitted={submitted}
      />
      <p className="mt-6 text-sm text-muted">
        Only Solana School staff can read your answers. Questions?{" "}
        <a
          href={env.NEXT_PUBLIC_DISCORD_INVITE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-green underline"
        >
          Ask on Discord
        </a>
        .
      </p>
    </>
  );
}

export default function Page() {
  return (
    <div className="wrap max-w-2xl! pt-14">
      <h1 className="font-display text-5xl uppercase">
        Apply to <em className="text-green not-italic">build</em>
      </h1>
      <Suspense fallback={<PageLoading />}>
        <Apply />
      </Suspense>
    </div>
  );
}
