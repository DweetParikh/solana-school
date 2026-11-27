/** The ways to sign in. Discord is connect-only (SPEC §15) and is deliberately absent. */
export const SIGN_IN_PROVIDERS = ["github", "twitter", "google", "solana"] as const;
export type SignInProvider = (typeof SIGN_IN_PROVIDERS)[number];

export const OAUTH_PROVIDERS = ["github", "twitter", "google"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export const providerLabels: Record<SignInProvider, string> = {
  github: "GitHub",
  twitter: "X",
  google: "Google",
  solana: "Solana wallet",
};

export const authErrors = {
  AccountInUse: "That account already belongs to a different Solana School user.",
  ProviderAlreadyLinked:
    "You already have an account of that type linked. Unlink it first to use another.",
  LastMethod: "You can't unlink your only way of signing in. Link another one first.",
  InvalidSignature: "We couldn't verify that wallet signature. Please try again.",
  RateLimited: "Too many attempts. Try again in a few minutes.",
} as const;

export type AuthErrorCode = keyof typeof authErrors;

/** Messages for `?error=` values. Unknown codes get a generic line, never the raw value. */
export function authErrorMessage(code: string | undefined) {
  if (!code) return null;
  return Object.hasOwn(authErrors, code)
    ? authErrors[code as AuthErrorCode]
    : "Sign-in didn't work. Please try again.";
}
