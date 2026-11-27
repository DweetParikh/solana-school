import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/brand/empty-state";
import { MemberForm } from "@/components/dashboard/member-form";
import { PageLoading } from "@/components/site/page-loading";
import { joinColumns } from "@/lib/admin/fields";
import { requireViewer } from "@/lib/auth/require-role";
import { myProfile } from "@/lib/community/community";
import { profileFields } from "@/lib/community/forms";
import { graduatedPlaces, studentPlaces } from "@/lib/coursework/places";
import { getDb } from "@/lib/db/client";
import { saveProfileAction } from "../actions";

export const metadata: Metadata = { title: "My profile", robots: { index: false } };

async function Profile({ searchParams }: Pick<PageProps<"/dashboard/profile">, "searchParams">) {
  const viewer = await requireViewer("/dashboard/profile");
  const db = getDb();
  const [places, profile] = await Promise.all([
    studentPlaces(db, viewer.id),
    myProfile(db, viewer.id),
  ]);
  const alumni = graduatedPlaces(places).length > 0;
  const { done } = await searchParams;

  return (
    <>
      <h1 className="text-4xl font-bold">My alumni profile</h1>
      {!alumni ? (
        <div className="mt-8">
          <EmptyState title="Alumni only">Your profile opens once you graduate.</EmptyState>
        </div>
      ) : (
        <>
          <p className="mt-2 text-muted">
            Tell people where you are now. Changes to a visible profile are public straight away.
          </p>
          {done === "saved" && (
            <p role="status" className="mt-5 rounded-xl border border-green p-3 text-green">
              Saved.
            </p>
          )}
          {profile?.visible && (
            <p className="mt-4">
              <Link href={`/people/${profile.handle}`} className="font-bold text-green underline">
                View your public profile →
              </Link>
            </p>
          )}
          <div className="mt-6">
            <MemberForm
              key={profile?.updatedAt.toISOString() ?? "new"}
              fields={profileFields}
              values={{
                name: profile?.name ?? viewer.name ?? "",
                handle: profile?.handle ?? "",
                headline: profile?.headline ?? "",
                currentRole: profile?.currentRole ?? "",
                currentCompanyOrProject: profile?.currentCompanyOrProject ?? "",
                bio: profile?.bio ?? "",
                links: (profile?.links ?? [])
                  .map((link) => joinColumns(link.label, link.url))
                  .join("\n"),
                visible: profile?.visible ?? false,
              }}
              action={saveProfileAction}
              buttons={[{ label: "Save profile", intent: "save" }]}
            />
          </div>
        </>
      )}
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/dashboard/profile">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Profile searchParams={searchParams} />
    </Suspense>
  );
}
