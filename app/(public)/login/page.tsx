import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { OAuthButton } from "@/components/auth/oauth-button";
import { WalletSignIn } from "@/components/auth/wallet-sign-in";
import { PageLoading } from "@/components/site/page-loading";
import { authErrorMessage, OAUTH_PROVIDERS, providerLabels } from "@/lib/auth/providers";
import { getCurrentViewer } from "@/lib/auth/require-role";
import { safeCallbackPath } from "@/lib/auth/safe-redirect";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

async function SignIn({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const callbackUrl = safeCallbackPath(params.callbackUrl);
  // Signed-in visitors are sent on, so a second person can't link onto this session.
  if (await getCurrentViewer()) redirect(callbackUrl);

  const error = authErrorMessage(typeof params.error === "string" ? params.error : undefined);

  if (!env.AUTH_SECRET) {
    return (
      <p role="status" className="mt-8 text-muted">
        Sign-in isn&apos;t set up on this server yet. (<code>AUTH_SECRET</code> is missing or too
        short.)
      </p>
    );
  }

  return (
    <div className="mt-8 space-y-3">
      {error && (
        <p role="alert" className="rounded-xl border border-orange p-3 text-sm text-orange">
          {error}
        </p>
      )}
      {OAUTH_PROVIDERS.map((provider) => (
        <OAuthButton
          key={provider}
          provider={provider}
          label={`Continue with ${providerLabels[provider]}`}
          callbackUrl={callbackUrl}
        />
      ))}
      <WalletSignIn
        label="Connect Solana wallet"
        callbackUrl={callbackUrl}
        cluster={env.NEXT_PUBLIC_SOLANA_CLUSTER}
      />
    </div>
  );
}

export default function Page({ searchParams }: PageProps<"/login">) {
  return (
    <div className="wrap max-w-md! pt-16">
      <h1 className="font-display text-5xl uppercase">
        Sign <em className="text-green not-italic">in</em>
      </h1>
      <p className="mt-3 text-muted">
        Already have an account? Sign in the same way as before. You can link more methods once
        you&apos;re in.
      </p>
      <Suspense fallback={<PageLoading />}>
        <SignIn searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
