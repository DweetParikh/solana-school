import type { Metadata } from "next";
import { Suspense } from "react";
import { OAuthButton } from "@/components/auth/oauth-button";
import { WalletSignIn } from "@/components/auth/wallet-sign-in";
import { PageLoading } from "@/components/site/page-loading";
import { unlinkAction } from "@/lib/auth/actions";
import {
  authErrorMessage,
  providerLabels,
  SIGN_IN_PROVIDERS,
  type SignInProvider,
} from "@/lib/auth/providers";
import { requireViewer } from "@/lib/auth/require-role";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Accounts", robots: { index: false } };

async function Accounts({ searchParams }: Pick<PageProps<"/settings/accounts">, "searchParams">) {
  const viewer = await requireViewer("/settings/accounts");
  const { error: code } = await searchParams;
  const error = authErrorMessage(typeof code === "string" ? code : undefined);
  const linked = new Map(viewer.accounts.map((account) => [account.provider, account]));
  const methodCount = SIGN_IN_PROVIDERS.filter((p) => linked.has(p)).length;

  const link = (provider: SignInProvider) =>
    provider === "solana" ? (
      <WalletSignIn
        label="Link wallet"
        callbackUrl="/settings/accounts"
        cluster={env.NEXT_PUBLIC_SOLANA_CLUSTER}
      />
    ) : (
      <OAuthButton
        provider={provider}
        label={`Link ${providerLabels[provider]}`}
        callbackUrl="/settings/accounts"
      />
    );

  return (
    <>
      {error && (
        <p role="alert" className="mt-6 rounded-xl border border-orange p-3 text-orange">
          {error}
        </p>
      )}
      <ul className="mt-8 space-y-4">
        {SIGN_IN_PROVIDERS.map((provider) => {
          const account = linked.get(provider);
          return (
            <li
              key={provider}
              className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-bg-raised p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <h2 className="text-lg font-bold">{providerLabels[provider]}</h2>
                <p className="font-mono text-xs break-all text-muted">
                  {account ? (account.username ?? "Linked") : "Not linked"}
                </p>
              </div>
              {account ? (
                <form action={unlinkAction} className="shrink-0">
                  <input type="hidden" name="provider" value={provider} />
                  <button
                    type="submit"
                    disabled={methodCount <= 1}
                    title={methodCount <= 1 ? "This is your only sign-in method" : undefined}
                    className="cursor-pointer rounded-full border-2 border-line px-4 py-2 text-sm font-bold hover:border-orange disabled:cursor-default disabled:opacity-50 disabled:hover:border-line"
                  >
                    Unlink<span className="sr-only"> {providerLabels[provider]}</span>
                  </button>
                </form>
              ) : (
                <div className="sm:w-64">{link(provider)}</div>
              )}
            </li>
          );
        })}
      </ul>
      {methodCount <= 1 && (
        <p className="mt-4 text-sm text-muted">
          Link a second method before you can unlink your only one.
        </p>
      )}
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/settings/accounts">) {
  return (
    <div className="wrap max-w-2xl! pt-14">
      <h1 className="text-4xl font-bold">Accounts</h1>
      <p className="mt-3 text-lg text-muted">The ways you can sign in to Solana School.</p>
      <Suspense fallback={<PageLoading />}>
        <Accounts searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
