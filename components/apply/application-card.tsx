/** An application's status on the dashboard, with the welcome checklist once accepted. */
import Link from "next/link";
import { ProgressSteps } from "@/components/brand/progress-steps";
import { StatusChip } from "@/components/brand/status-chip";
import type { ApplicationStatus } from "@/lib/admissions/applications";

const messages: Record<ApplicationStatus, string> = {
  draft: "You haven't submitted this yet.",
  submitted: "We've got it. We'll email you when there's a decision.",
  under_review: "We're reading it now. We'll email you when there's a decision.",
  accepted: "Welcome to the class!",
  waitlisted: "You're on the waitlist. We'll email you if a place opens up.",
  rejected:
    "We couldn't offer you a place this time. We'd be glad to see you apply to a future class.",
};

export function ApplicationCard({
  cohortName,
  status,
  editable,
  hasGithub,
  hasWallet,
  discordUrl,
}: {
  cohortName: string;
  status: ApplicationStatus;
  editable: boolean;
  hasGithub: boolean;
  hasWallet: boolean;
  discordUrl: string;
}) {
  return (
    <li className="rounded-2xl border border-border-subtle bg-bg-raised p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{cohortName} application</h2>
        <StatusChip status={status} />
      </div>
      <p className="mt-2 text-muted">
        {status === "draft" && !editable
          ? "Applications closed before this was submitted."
          : messages[status]}
      </p>
      {editable && (
        <Link href="/apply" className="mt-3 inline-block font-bold text-green underline">
          {status === "draft" ? "Finish my application" : "Edit my application"}
        </Link>
      )}
      {status === "accepted" && (
        <div className="mt-4 space-y-3">
          <ProgressSteps
            title="Before the first session"
            meta=""
            steps={[
              { label: "Join Discord" },
              { label: "Link your GitHub account", done: hasGithub },
              { label: "Link a Solana wallet", done: hasWallet },
              {
                label: "Set a recognisable name in our Discord server",
                detail: "So hosts know who you are.",
              },
            ]}
          />
          <p className="flex flex-wrap gap-4 text-sm font-bold">
            <a
              href={discordUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-green underline"
            >
              Join Discord
            </a>
            {(!hasGithub || !hasWallet) && (
              <Link href="/settings/accounts" className="text-green underline">
                Link accounts
              </Link>
            )}
          </p>
        </div>
      )}
    </li>
  );
}
