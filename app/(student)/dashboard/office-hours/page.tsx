import type { Metadata } from "next";
import { Suspense } from "react";
import { Avatar } from "@/components/brand/avatar";
import { EmptyState } from "@/components/brand/empty-state";
import { Booking } from "@/components/dashboard/booking";
import { PageLoading } from "@/components/site/page-loading";
import { requireViewer } from "@/lib/auth/require-role";
import { studentPlaces } from "@/lib/coursework/places";
import { getDb } from "@/lib/db/client";
import { listStaffLinks } from "@/lib/office-hours";

export const metadata: Metadata = { title: "Office hours", robots: { index: false } };

async function OfficeHours() {
  const viewer = await requireViewer("/dashboard/office-hours");
  const db = getDb();
  // Students only (SPEC §6.11): booking links aren't loaded for anyone else.
  const isStudent = (await studentPlaces(db, viewer.id)).length > 0;
  const staff = isStudent ? (await listStaffLinks(db)).filter((person) => person.calLink) : [];

  return (
    <>
      <h1 className="text-4xl font-bold">Office hours</h1>
      <p className="mt-2 text-muted">Book time with a mentor or teaching assistant.</p>
      <div className="mt-8">
        {!isStudent ? (
          <EmptyState title="Students only">
            Office hours open once you have a place in a class.
          </EmptyState>
        ) : staff.length === 0 ? (
          <EmptyState title="No times yet">Booking links will appear here.</EmptyState>
        ) : (
          <ul className="space-y-4">
            {staff.map((person) => (
              <li
                key={person.userId}
                className="rounded-2xl border border-border-subtle bg-bg-raised p-5"
              >
                <div className="flex items-center gap-4">
                  <Avatar name={person.name} ring={person.role === "ta" ? "yellow" : "green"} />
                  <div>
                    <h2 className="text-lg font-bold">{person.name}</h2>
                    <p className="font-mono text-xs tracking-[0.1em] text-green uppercase">
                      {person.role === "ta" ? "Teaching assistant" : "Mentor"}
                    </p>
                  </div>
                </div>
                <Booking calLink={person.calLink!} name={person.name} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<PageLoading />}>
      <OfficeHours />
    </Suspense>
  );
}
