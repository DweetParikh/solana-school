import type { Metadata } from "next";
import { env } from "@/lib/env";
import { anton, diatype, diatypeMono } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  title: { default: "Solana School", template: "%s · Solana School" },
  description: "Cohort-based, hands-on Solana developer classes. Come curious. Leave shipping.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${anton.variable} ${diatype.variable} ${diatypeMono.variable}`}
    >
      <body className="flex min-h-dvh flex-col antialiased">{children}</body>
    </html>
  );
}
