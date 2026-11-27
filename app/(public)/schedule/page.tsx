import type { Metadata } from "next";
import { ComingSoon } from "@/components/site/coming-soon";

export const metadata: Metadata = { title: "Schedule" };

export default function Page() {
  return <ComingSoon title="Schedule">Session dates will be announced on Discord.</ComingSoon>;
}
