import type { OAuthProvider, SignInProvider } from "./providers";

/** What a provider told us about the person signing in. */
export type Identity = {
  provider: SignInProvider;
  providerAccountId: string;
  username: string | null;
  /** Set only when the provider vouches that the person controls it. */
  verifiedEmail: string | null;
  name: string | null;
  image: string | null;
};

type Profile = Record<string, unknown>;

const str = (value: unknown) => (typeof value === "string" && value ? value : null);

export function identityFromOAuth(
  provider: OAuthProvider,
  providerAccountId: string,
  profile: Profile,
): Identity {
  const base = { provider, providerAccountId, verifiedEmail: null };

  if (provider === "github") {
    const username = str(profile.login);
    return {
      ...base,
      username,
      name: str(profile.name) ?? username,
      image: str(profile.avatar_url),
    };
  }
  if (provider === "twitter") {
    const data = (profile.data ?? {}) as Profile;
    return {
      ...base,
      username: str(data.username),
      name: str(data.name),
      image: str(data.profile_image_url),
    };
  }
  // Google is the only provider whose email is trusted (SPEC §4.1).
  const email = str(profile.email)?.toLowerCase() ?? null;
  return {
    ...base,
    verifiedEmail: profile.email_verified === true ? email : null,
    username: email,
    name: str(profile.name),
    image: str(profile.picture),
  };
}

export function identityFromWallet(address: string): Identity {
  return {
    provider: "solana",
    providerAccountId: address,
    username: address,
    verifiedEmail: null,
    name: `${address.slice(0, 4)}…${address.slice(-4)}`,
    image: null,
  };
}
