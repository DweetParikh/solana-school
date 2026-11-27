import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/site/page-loading";

export const metadata: Metadata = {
  // One neutral title for every page: metadata is sent even when the page 404s.
  title: { absolute: "Solana School" },
  robots: { index: false, follow: false },
};

// Every page here depends on who is asking, so instant-navigation checks don't apply.
export const instant = false;

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<PageLoading />}>{children}</Suspense>;
}
