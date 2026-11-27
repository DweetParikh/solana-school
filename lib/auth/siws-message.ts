/** The text a wallet signs (SPEC §4.2). Shared by the browser and the server. */
export const SIWS_STATEMENT = "Sign in to Solana School";

export type SiwsFields = {
  domain: string;
  address: string;
  statement: string;
  chainId: string;
  nonce: string;
  issuedAt: string;
  expirationTime: string;
};

const HEADER = " wants you to sign in with your Solana account:";

export function formatSiwsMessage(f: SiwsFields) {
  return [
    `${f.domain}${HEADER}`,
    f.address,
    "",
    f.statement,
    "",
    `Chain ID: ${f.chainId}`,
    `Nonce: ${f.nonce}`,
    `Issued At: ${f.issuedAt}`,
    `Expiration Time: ${f.expirationTime}`,
  ].join("\n");
}

const PATTERN = new RegExp(
  `^([^\\n]+)${HEADER}\\n([^\\n]+)\\n\\n([^\\n]+)\\n\\nChain ID: ([^\\n]+)\\n` +
    `Nonce: ([^\\n]+)\\nIssued At: ([^\\n]+)\\nExpiration Time: ([^\\n]+)$`,
);

/** Strict: anything that isn't exactly the format above is rejected. */
export function parseSiwsMessage(message: string): SiwsFields | null {
  const match = PATTERN.exec(message);
  if (!match) return null;
  const [, domain, address, statement, chainId, nonce, issuedAt, expirationTime] = match;
  return {
    domain: domain!,
    address: address!,
    statement: statement!,
    chainId: chainId!,
    nonce: nonce!,
    issuedAt: issuedAt!,
    expirationTime: expirationTime!,
  };
}
