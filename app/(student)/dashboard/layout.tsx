/** The docs-style dashboard frame (SPEC §11.6). Each page checks who is asking. */
import { Suspense } from "react";
import { DashboardLinks, DashboardNav } from "@/components/dashboard/dashboard-nav";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const nav = (
    <Suspense fallback={<DashboardLinks current={null} />}>
      <DashboardNav />
    </Suspense>
  );

  return (
    <div className="wrap grid gap-8 pt-10 lg:grid-cols-[220px_1fr]">
      <aside>
        <details className="rounded-xl border border-border-subtle p-2 lg:hidden">
          <summary className="cursor-pointer px-3 py-1 font-bold">Dashboard menu</summary>
          <div className="mt-2">{nav}</div>
        </details>
        <div className="hidden lg:block">{nav}</div>
      </aside>
      <div className="w-full max-w-3xl min-w-0">{children}</div>
    </div>
  );
}
