import type { Metadata } from "next";
import { Suspense } from "react";
import { LinkAction } from "@/components/site/link-action";
import { PageLoading } from "@/components/site/page-loading";
import { unsubscribeAction } from "../actions";

export const metadata: Metadata = {
  title: "Unsubscribe",
  robots: { index: false },
  referrer: "no-referrer",
};

async function Content({ searchParams }: Pick<PageProps<"/waitlist/unsubscribe">, "searchParams">) {
  const { token, result } = await searchParams;
  return (
    <LinkAction
      token={typeof token === "string" ? token : undefined}
      result={typeof result === "string" ? result : undefined}
      action={unsubscribeAction}
      title="Unsubscribe"
      explain="Press the button to stop receiving waitlist emails from Solana School."
      button="Unsubscribe me"
      done={{ title: "You're unsubscribed", text: "We won't send you any more waitlist emails." }}
    />
  );
}

export default function Page({ searchParams }: PageProps<"/waitlist/unsubscribe">) {
  return (
    <div className="wrap max-w-2xl! pt-20">
      <h1 className="sr-only">Unsubscribe from the waitlist</h1>
      <Suspense fallback={<PageLoading />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
