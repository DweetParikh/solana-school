import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { AdminShell } from "@/components/admin/shell";
import {
  buttonClass,
  cardClass,
  dangerButtonClass,
  inputClass,
  primaryButtonClass,
} from "@/components/admin/ui";
import { StatusChip } from "@/components/brand/status-chip";
import { applicationFields, experienceLevels } from "@/lib/admissions/fields";
import { getForReview, type Decision } from "@/lib/admissions/review";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { addCommentAction, decideAction, markUnderReviewAction } from "../actions";

const notices: Record<string, string> = {
  commented: "Comment added.",
  review: "Marked as under review.",
  decided: "Decision saved. The applicant is being emailed.",
};

const choices: { decision: Decision; label: string; ask: string; style: string }[] = [
  { decision: "accepted", label: "Accept", ask: "Accept", style: primaryButtonClass },
  { decision: "waitlisted", label: "Waitlist", ask: "Waitlist", style: buttonClass },
  { decision: "rejected", label: "Reject", ask: "Reject", style: dangerButtonClass },
];

const time = (date: Date) => `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;

function answer(name: string, value: unknown) {
  if (name === "commitment") return value === true ? "Agreed" : "Not agreed";
  if (name === "experienceLevel") {
    return experienceLevels[value as keyof typeof experienceLevels] ?? "—";
  }
  // Answers are shown as plain text, so a link in one is never clickable by accident.
  return typeof value === "string" && value ? value : "—";
}

export default async function Page({
  params,
  searchParams,
}: PageProps<"/staff/applications/[id]">) {
  const viewer = await requireStaff("ta");
  const id = z.uuid().safeParse((await params).id).data;
  const application = id ? await getForReview(getDb(), id) : null;
  if (!application) notFound();
  const { done, error } = await searchParams;
  const notice = typeof done === "string" ? notices[done] : undefined;
  const name = String(application.answers.name ?? "this applicant");
  const github = String(application.answers.githubUsername ?? "");

  return (
    <AdminShell
      viewer={viewer}
      path="/applications"
      title={name}
      intro={application.cohortName}
      actions={
        <Link href={staffHref("/applications")} className={buttonClass}>
          Back to list
        </Link>
      }
    >
      {notice && (
        <p role="status" className="mb-4 rounded-lg border border-green p-3 text-green">
          {notice}
        </p>
      )}
      {typeof error === "string" && (
        <p role="alert" className="mb-4 rounded-lg border border-orange p-3 text-orange">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
        <StatusChip status={application.status} />
        {application.submittedAt && <span>Submitted {time(application.submittedAt)}</span>}
        {application.decidedAt && (
          <span>
            · Decided {time(application.decidedAt)} by {application.decidedByName ?? "a mentor"}
          </span>
        )}
      </div>

      <dl className={`${cardClass} mt-4 space-y-4`}>
        <div>
          <dt className="text-sm text-muted">GitHub</dt>
          <dd>
            {/^[A-Za-z0-9-]{1,39}$/.test(github) ? (
              <a
                href={`https://github.com/${github}`}
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-green"
              >
                {github}
              </a>
            ) : (
              "—"
            )}
          </dd>
        </div>
        {applicationFields.map((field) => (
          <div key={field.name}>
            <dt className="text-sm text-muted">{field.label}</dt>
            <dd className="break-words whitespace-pre-wrap">
              {answer(field.name, application.answers[field.name])}
            </dd>
          </div>
        ))}
      </dl>

      {viewer.staffRole === "mentor" && (
        <section className="mt-6">
          <h2 className="text-xl font-bold">Decision</h2>
          <p className="mt-1 text-sm text-muted">
            A decision emails the applicant straight away. Accepting also adds them to the class.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            {application.status === "submitted" && (
              <form action={markUnderReviewAction.bind(null, application.id)}>
                <button type="submit" className={buttonClass}>
                  Mark under review
                </button>
              </form>
            )}
            <form action={decideAction.bind(null, application.id)} className="flex flex-wrap gap-3">
              {choices
                .filter((choice) => choice.decision !== application.status)
                .map((choice) => (
                  <ConfirmButton
                    key={choice.decision}
                    name="decision"
                    value={choice.decision}
                    message={`${choice.ask} ${name}? They'll be emailed straight away.${
                      application.status === "accepted"
                        ? " This also removes their place in the class."
                        : ""
                    }`}
                    className={choice.style}
                  >
                    {choice.label}
                  </ConfirmButton>
                ))}
            </form>
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-xl font-bold">Staff comments</h2>
        <p className="mt-1 text-sm text-muted">Applicants never see these.</p>
        <form action={addCommentAction.bind(null, application.id)} className="mt-3">
          <label htmlFor="body" className="sr-only">
            New comment
          </label>
          <textarea
            id="body"
            name="body"
            rows={3}
            maxLength={2000}
            required
            className={inputClass}
          />
          <button type="submit" className={`${buttonClass} mt-2`}>
            Add comment
          </button>
        </form>
        <ul className="mt-4 space-y-2">
          {application.comments.map((comment) => (
            <li key={comment.id} className={cardClass}>
              <p className="text-sm text-muted">
                {comment.author ?? "Former staff"} · {time(comment.createdAt)}
              </p>
              <p className="break-words whitespace-pre-wrap">{comment.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}
