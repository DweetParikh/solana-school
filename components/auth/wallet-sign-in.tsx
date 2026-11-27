"use client";

import { useState } from "react";
import { WalletReadyState, type Adapter } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import { clusterApiUrl, type Cluster } from "@solana/web3.js";
import bs58 from "bs58";
import { signIn } from "next-auth/react";
import { pillStyles } from "@/components/brand/pill-button";
import { authErrorMessage } from "@/lib/auth/providers";
import { formatSiwsMessage, type SiwsFields } from "@/lib/auth/siws-message";

type Props = { label: string; callbackUrl: string; cluster: Cluster };

/** Lists installed Wallet Standard wallets (Phantom, Solflare, Backpack and others). */
function WalletList({ label, callbackUrl }: Omit<Props, "cluster">) {
  const { wallets } = useWallet();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const available = wallets.filter(
    ({ readyState }) =>
      readyState === WalletReadyState.Installed || readyState === WalletReadyState.Loadable,
  );

  async function signInWith(adapter: Adapter) {
    setError(null);
    setBusy(adapter.name);
    try {
      if (!("signMessage" in adapter)) {
        setError("That wallet can't sign messages. Try another one.");
        return;
      }
      await adapter.connect();
      const address = adapter.publicKey?.toBase58();
      if (!address) throw new Error("No wallet address");

      const response = await fetch("/api/auth/siws/nonce", { method: "POST" });
      if (!response.ok) {
        setError(authErrorMessage(response.status === 429 ? "RateLimited" : "unknown"));
        return;
      }
      const challenge = (await response.json()) as Omit<SiwsFields, "address">;
      const message = formatSiwsMessage({ ...challenge, address });
      const signature = await adapter.signMessage(new TextEncoder().encode(message));

      const result = await signIn("solana", {
        message,
        signature: bs58.encode(signature),
        redirect: false,
      });
      if (result?.error) {
        setError(authErrorMessage(result.code ?? "unknown"));
        return;
      }
      // A full load, so the header and page reflect the new session.
      window.location.assign(callbackUrl);
    } catch {
      setError("The wallet request was cancelled or failed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={pillStyles({ variant: "secondary", className: "w-full" })}
      >
        {label}
      </button>
      {open && (
        <ul className="mt-3 space-y-2">
          {available.map(({ adapter }) => (
            <li key={adapter.name}>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => signInWith(adapter)}
                className="flex w-full cursor-pointer items-center gap-3 rounded-xl border-2 border-line bg-bg-raised px-4 py-3 text-left hover:border-green disabled:cursor-wait disabled:opacity-60"
              >
                {/* Icons are data: URIs supplied by the wallet itself. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={adapter.icon} alt="" width={24} height={24} />
                <span className="font-bold">{adapter.name}</span>
                {busy === adapter.name && (
                  <span className="ml-auto text-sm text-muted">Check your wallet…</span>
                )}
              </button>
            </li>
          ))}
          {available.length === 0 && (
            <li className="text-sm text-muted">
              No Solana wallet found. Install Phantom, Solflare or Backpack, then reload this page.
            </li>
          )}
        </ul>
      )}
      <p role="alert" className="mt-2 text-sm text-orange">
        {error}
      </p>
    </div>
  );
}

export function WalletSignIn({ cluster, ...props }: Props) {
  return (
    <ConnectionProvider endpoint={clusterApiUrl(cluster)}>
      <WalletProvider wallets={[]} autoConnect={false}>
        <WalletList {...props} />
      </WalletProvider>
    </ConnectionProvider>
  );
}
