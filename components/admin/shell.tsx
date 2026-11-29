/** Docs-style admin layout (SPEC §5.4, §11.6). Hiding links is convenience, not security. */
import Link from "next/link";
import { DocsSidebar, type DocsSection } from "@/components/brand/docs-sidebar";
import { resources } from "@/lib/admin/resources";
import { staffHref } from "@/lib/admin/href";
import { signOutAction } from "@/lib/auth/actions";
import type { Viewer } from "@/lib/auth/roles";

function sections(role: Viewer["staffRole"]): DocsSection[] {
  const overview = { items: [{ label: "Overview", href: staffHref() }] };
  const classroom = {
    title: "Class",
    items: [
      { label: "Sessions & attendance", href: staffHref("/sessions") },
      { label: "Applications", href: staffHref("/applications") },
      { label: "Assignments", href: staffHref("/assignments") },
      { label: "Pull requests", href: staffHref("/submissions") },
      { label: "Students", href: staffHref("/students") },
      { label: "Office hours", href: staffHref("/office-hours") },
    ],
  };
  if (role !== "mentor") return [overview, classroom];
  return [
    overview,
    classroom,
    {
      title: "Content",
      items: resources.map((r) => ({ label: r.title, href: staffHref(`/${r.key}`) })),
    },
    {
      title: "Admin",
      items: [
        { label: "Waitlist", href: staffHref("/waitlist") },
        { label: "Emails", href: staffHref("/emails") },
        { label: "Staff & roles", href: staffHref("/access") },
        { label: "Audit log", href: staffHref("/audit") },
      ],
    },
  ];
}

export function AdminShell({
  viewer,
  path,
  title,
  intro,
  actions,
  children,
}: {
  viewer: Viewer;
  /** Sidebar entry to highlight, relative to the staff root, e.g. "/faq". */
  path: string;
  title: string;
  intro?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const nav = (
    <DocsSidebar label="Admin" sections={sections(viewer.staffRole)} activeHref={staffHref(path)} />
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b border-border-subtle px-5 py-3">
        <span className="flex items-center gap-2 font-mono text-[13px] font-semibold tracking-[0.16em] text-green">
          {/* eslint-disable-next-line @next/next/no-img-element -- a tiny static SVG */}
          <img src="/brand/solana-mark.svg" alt="" width={24} height={22} />
          STAFF
        </span>
        <span className="ml-auto text-sm text-muted">
          {viewer.name} · {viewer.staffRole}
        </span>
        <Link href="/" className="text-sm underline hover:text-green">
          View site
        </Link>
        <form action={signOutAction}>
          <button type="submit" className="cursor-pointer text-sm underline hover:text-green">
            Sign out
          </button>
        </form>
      </header>
      <div className="grid flex-1 gap-6 p-5 lg:grid-cols-[220px_1fr]">
        <aside>
          <details className="rounded-xl border border-border-subtle p-2 lg:hidden">
            <summary className="cursor-pointer px-3 py-1 font-bold">Menu</summary>
            <div className="mt-2">{nav}</div>
          </details>
          <div className="hidden lg:block">{nav}</div>
        </aside>
        <main className="w-full max-w-4xl min-w-0 pb-16">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-3xl font-bold">{title}</h1>
            {actions}
          </div>
          {intro && <p className="mt-2 text-muted">{intro}</p>}
          <div className="mt-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
