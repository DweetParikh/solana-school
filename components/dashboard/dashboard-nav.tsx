"use client";

import { usePathname } from "next/navigation";
import { DocsSidebar, type DocsSection } from "@/components/brand/docs-sidebar";

const sections: DocsSection[] = [
  {
    items: [
      { label: "Overview", href: "/dashboard" },
      { label: "Assignments", href: "/dashboard/assignments" },
      { label: "Sessions & materials", href: "/dashboard/sessions" },
      { label: "Leaderboard", href: "/dashboard/leaderboard" },
      { label: "Office hours", href: "/dashboard/office-hours" },
      { label: "Demo Day project", href: "/dashboard/demo" },
    ],
  },
  {
    title: "Alumni",
    items: [
      { label: "My profile", href: "/dashboard/profile" },
      { label: "My review", href: "/dashboard/review" },
    ],
  },
];

/** `current` is null while the address is still unknown. */
export function DashboardLinks({ current }: { current: string | null }) {
  // A detail page keeps its section highlighted.
  const active = sections
    .flatMap((section) => section.items)
    .map((item) => item.href)
    .filter((href) => current === href || current?.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
  return <DocsSidebar label="Dashboard" sections={sections} activeHref={active} />;
}

export function DashboardNav() {
  return <DashboardLinks current={usePathname()} />;
}
