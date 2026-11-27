import type { Metadata } from "next";
import { ComingSoon } from "@/components/site/coming-soon";

export const metadata: Metadata = { title: "Apply" };

export default function Page() {
  return (
    <ComingSoon title="Applying online">
      Applications aren&apos;t open on this site yet. Follow Discord for news.
    </ComingSoon>
  );
}
