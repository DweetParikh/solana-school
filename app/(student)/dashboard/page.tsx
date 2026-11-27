import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/brand/empty-state";
import { PageLoading } from "@/components/site/page-loading";
import { requireViewer } from "@/lib/auth/require-role";

export const metadata: Metadata = { title: "Dashboard", robots: { index: false } };

/** SPEC §4.1 banners now; the full dashboard is phase 10. */
async function Dashboard() {
  const viewer = await requireViewer("/dashboard");
  const has = (provider: string) => viewer.accounts.some((a) => a.provider === provider);
  const prompts = [
    !has("github") && { title: "Connect GitHub", why: "You'll need it for assignments." },
    !has("solana") && { title: "Connect wallet", why: "You'll need it for certificates." },
  ].filter((prompt) => !!prompt);

  return (
    <>
      <h1 className="text-4xl font-bold">Hi, {viewer.name || "builder"}</h1>
      <ul className="mt-8 space-y-3">
        {prompts.map((prompt) => (
          <li key={prompt.title} className="rounded-2xl border border-purple bg-purple/10 p-5">
            <Link href="/settings/accounts" className="font-bold hover:text-green">
              {prompt.title} →
            </Link>
            <p className="text-muted">{prompt.why}</p>
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <EmptyState title="More coming soon">
          Your schedule, assignments and progress will appear here.
        </EmptyState>
      </div>
    </>
  );
}

export default function Page() {
  return (
    <div className="wrap max-w-3xl! pt-14">
      <Suspense fallback={<PageLoading />}>
        <Dashboard />
      </Suspense>
    </div>
  );
}
