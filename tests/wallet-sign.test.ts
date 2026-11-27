/**
 * The browser signing step, run through the real Wallet Standard adapter that Phantom,
 * Solflare and Backpack go through. Only the wallet itself is fake.
 */
import { PGlite } from "@electric-sql/pglite";
import { ed25519 } from "@noble/curves/ed25519.js";
import { StandardWalletAdapter } from "@solana/wallet-standard-wallet-adapter-base";
import bs58 from "bs58";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createSiwsChallenge, verifySiws } from "../lib/auth/siws";
import { CannotSignError, signWithWallet } from "../lib/auth/wallet-sign";
import * as s from "../lib/db/schema";

const client = new PGlite();
const db = drizzle(client, { schema: s });
const config = { domain: "localhost:3000", chainId: "devnet" };

beforeAll(() => migrate(db, { migrationsFolder: "drizzle" }), 60_000);
afterAll(() => client.close());

function standardWallet({ signsMessages }: { signsMessages: boolean }) {
  const secretKey = ed25519.utils.randomSecretKey();
  const publicKey = ed25519.getPublicKey(secretKey);
  const address = bs58.encode(publicKey);
  const account = {
    address,
    publicKey,
    chains: ["solana:devnet"] as const,
    features: signsMessages ? (["solana:signMessage"] as const) : ([] as const),
  };
  let accounts: (typeof account)[] = [];

  const wallet = {
    version: "1.0.0" as const,
    name: "Test Wallet",
    icon: "data:image/svg+xml;base64,PHN2Zy8+" as const,
    chains: ["solana:devnet"] as const,
    // Like real wallets: no accounts are shared until the user connects.
    get accounts() {
      return accounts;
    },
    features: {
      "standard:connect": {
        version: "1.0.0",
        connect: async () => {
          accounts = [account];
          return { accounts };
        },
      },
      "standard:events": { version: "1.0.0", on: () => () => {} },
      // The adapter requires every Solana wallet to sign transactions too. Unused here.
      "solana:signTransaction": {
        version: "1.0.0",
        supportedTransactionVersions: ["legacy", 0],
        signTransaction: async () => [],
      },
      ...(signsMessages && {
        "solana:signMessage": {
          version: "1.1.0",
          signMessage: async (...inputs: { message: Uint8Array }[]) =>
            inputs.map(({ message }) => ({
              signedMessage: message,
              signature: ed25519.sign(message, secretKey),
            })),
        },
      }),
    },
  };
  type AdapterWallet = ConstructorParameters<typeof StandardWalletAdapter>[0]["wallet"];
  // The adapter reports itself unusable outside a browser. It decides when constructed.
  vi.stubGlobal("window", {});
  vi.stubGlobal("document", {});
  const adapter = new StandardWalletAdapter({ wallet: wallet as AdapterWallet });
  vi.unstubAllGlobals();
  return { address, adapter };
}

const challenge = () => createSiwsChallenge(db, config, new Date());

describe("signWithWallet", () => {
  it("signs with a Wallet Standard wallet, and the server accepts it", async () => {
    const { adapter, address } = standardWallet({ signsMessages: true });
    // The trap: before connecting, the adapter has no signMessage at all.
    expect("signMessage" in adapter).toBe(false);

    const signed = await signWithWallet(adapter, challenge);

    expect(await verifySiws(db, signed, config, new Date())).toBe(address);
  });

  it("reports a wallet that really can't sign, without requesting a challenge", async () => {
    const { adapter } = standardWallet({ signsMessages: false });
    let requested = false;
    await expect(
      signWithWallet(adapter, async () => {
        requested = true;
        return challenge();
      }),
    ).rejects.toThrow(CannotSignError);
    expect(requested).toBe(false);
  });
});
