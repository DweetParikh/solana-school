import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AssignmentCards } from "@/components/assignments/assignment-cards";
import { EmptyState } from "@/components/brand/empty-state";
import { PageLoading } from "@/components/site/page-loading";
import { requireViewer } from "@/lib/auth/require-role";
import { listAssignmentsFor } from "@/lib/coursework/assignments";
import { getDb } from "@/lib/db/client";

export const metadata: Metadata = { title: "Assignments", robots: { index: false } };

async function Assignments() {
  const viewer = await requireViewer("/dashboard/assignments");
  const assignments = await listAssignmentsFor(getDb(), viewer.id);
  const hasGithub = viewer.accounts.some((a) => a.provider === "github");

  return (
    <>
      <p>
        <Link href="/dashboard" className="text-sm underline hover:text-green">
          ← Dashboard
        </Link>
      </p>
      <h1 className="mt-3 text-4xl font-bold">Assignments</h1>
      <p className="mt-2 text-muted">You hand in each one as a pull request on GitHub.</p>
      {!hasGithub && (
        <p className="mt-6 rounded-xl border border-purple bg-purple/10 p-4">
          <Link href="/settings/accounts" className="font-bold hover:text-green">
            Connect GitHub →
          </Link>{" "}
          Without it, we can&apos;t tell which pull requests are yours.
        </p>
      )}
      <div className="mt-8">
        {assignments.length === 0 ? (
          <EmptyState title="Nothing here yet">
            Assignments appear here once you have a place in a class and they&apos;re published.
          </EmptyState>
        ) : (
          <AssignmentCards assignments={assignments} now={new Date()} />
        )}
      </div>
    </>
  );
}

export default function Page() {
  return (
    <div className="wrap max-w-3xl! pt-14">
      <Suspense fallback={<PageLoading />}>
        <Assignments />
      </Suspense>
    </div>
  );
}
