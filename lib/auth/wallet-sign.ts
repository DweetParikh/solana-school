/** The browser's half of Sign In With Solana: connect a wallet and sign the challenge. */
import type { Adapter, MessageSignerWalletAdapter } from "@solana/wallet-adapter-base";
import bs58 from "bs58";
import { formatSiwsMessage, type SiwsFields } from "./siws-message";

export type SiwsChallenge = Omit<SiwsFields, "address">;

export class CannotSignError extends Error {}

const canSign = (adapter: Adapter): adapter is Adapter & MessageSignerWalletAdapter =>
  "signMessage" in adapter;

export async function signWithWallet(adapter: Adapter, getChallenge: () => Promise<SiwsChallenge>) {
  await adapter.connect();
  // Only check after connecting: Wallet Standard adapters add `signMessage` once they
  // know which features the connected account has.
  if (!canSign(adapter)) throw new CannotSignError();
  const address = adapter.publicKey?.toBase58();
  if (!address) throw new Error("The wallet did not share an address");

  const message = formatSiwsMessage({ ...(await getChallenge()), address });
  const signature = await adapter.signMessage(new TextEncoder().encode(message));
  return { message, signature: bs58.encode(signature) };
}
