import type { Metadata } from "next";
import { Suspense } from "react";
import { LinkAction } from "@/components/site/link-action";
import { PageLoading } from "@/components/site/page-loading";
import { confirmAction } from "../actions";

export const metadata: Metadata = {
  title: "Confirm your email",
  robots: { index: false },
  // The address bar holds a personal token.
  referrer: "no-referrer",
};

async function Content({ searchParams }: Pick<PageProps<"/waitlist/confirm">, "searchParams">) {
  const { token, result } = await searchParams;
  return (
    <LinkAction
      token={typeof token === "string" ? token : undefined}
      result={typeof result === "string" ? result : undefined}
      action={confirmAction}
      title="Confirm your email"
      explain="Press the button and we'll email you when applications open."
      button="Confirm my email"
      done={{ title: "You're confirmed", text: "We'll email you when applications open." }}
    />
  );
}

export default function Page({ searchParams }: PageProps<"/waitlist/confirm">) {
  return (
    <div className="wrap max-w-2xl! pt-20">
      <h1 className="sr-only">Waitlist confirmation</h1>
      <Suspense fallback={<PageLoading />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
