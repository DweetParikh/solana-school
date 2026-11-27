import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/brand/empty-state";
import { ClassPicker } from "@/components/dashboard/class-picker";
import { MemberForm } from "@/components/dashboard/member-form";
import { PageLoading } from "@/components/site/page-loading";
import { requireViewer } from "@/lib/auth/require-role";
import { myReviews } from "@/lib/community/community";
import { reviewFields } from "@/lib/community/forms";
import { graduatedPlaces, studentPlaces } from "@/lib/coursework/places";
import { getDb } from "@/lib/db/client";
import { saveReviewAction } from "../actions";

export const metadata: Metadata = { title: "My review", robots: { index: false } };

const notices: Record<string, string> = {
  submitted: "Thanks. A mentor will look at it before it appears on the Reviews wall.",
  unchanged: "Nothing changed.",
};

const statuses = {
  pending: "Waiting for a mentor to approve it. It isn't public yet.",
  approved: "Approved and on the Reviews wall. Editing it takes it down until it's approved again.",
  rejected: "It wasn't approved. You can edit it and send it again.",
};

async function Review({ searchParams }: Pick<PageProps<"/dashboard/review">, "searchParams">) {
  const viewer = await requireViewer("/dashboard/review");
  const db = getDb();
  const [places, reviews] = await Promise.all([
    studentPlaces(db, viewer.id),
    myReviews(db, viewer.id),
  ]);
  const graduated = graduatedPlaces(places);
  const { class: requested, done } = await searchParams;
  const place = graduated.find((item) => item.slug === requested) ?? graduated[0];
  const review = reviews.find((item) => item.cohortId === place?.cohortId);
  const notice = typeof done === "string" ? notices[done] : undefined;

  return (
    <>
      <h1 className="text-4xl font-bold">My review</h1>
      {!place ? (
        <div className="mt-8">
          <EmptyState title="Alumni only">You can review a class once you graduate.</EmptyState>
        </div>
      ) : (
        <>
          <p className="mt-2 text-muted">One review for each class you graduate from.</p>
          <ClassPicker basePath="/dashboard/review" classes={graduated} selected={place.slug} />
          {notice && (
            <p role="status" className="mt-5 rounded-xl border border-green p-3 text-green">
              {notice}
            </p>
          )}
          {review && (
            <p className="mt-5 rounded-xl border border-purple bg-purple/10 p-3">
              {statuses[review.status]}
            </p>
          )}
          <div className="mt-6">
            <MemberForm
              key={`${place.cohortId}:${review?.status}:${review?.body}`}
              fields={reviewFields}
              values={{
                authorName: review?.authorName ?? viewer.name ?? "",
                body: review?.body ?? "",
              }}
              action={saveReviewAction.bind(null, place.cohortId)}
              buttons={[{ label: review ? "Send changes" : "Send review", intent: "submit" }]}
            />
          </div>
        </>
      )}
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/dashboard/review">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Review searchParams={searchParams} />
    </Suspense>
  );
}
