import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/site/placeholder-page";

export const metadata: Metadata = { title: "Terms", robots: { index: false } };

export default function Page() {
  return <PlaceholderPage title="Terms" />;
}
