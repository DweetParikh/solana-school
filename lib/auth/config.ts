/**
 * Auth.js configuration. Dependencies are passed in so tests can run real sign-ins
 * against an in-memory database.
 */
import { CredentialsSignin, type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import Twitter from "next-auth/providers/twitter";
import { z } from "zod";
import type { Db } from "../db/queries/public";
import { resolveSignIn } from "./accounts";
import { identityFromOAuth, identityFromWallet } from "./identity";
import { OAUTH_PROVIDERS, type AuthErrorCode, type OAuthProvider } from "./providers";
import { sessionUserId } from "./session-token";
import { verifySiws, type SiwsConfig } from "./siws";

type Keys = { clientId: string; clientSecret: string };

export type AuthDeps = {
  getDb: () => Db;
  secret: string | undefined;
  siws: SiwsConfig;
  oauth: Partial<Record<OAuthProvider, Keys>>;
  withinLoginLimit: (request: Request) => Promise<boolean>;
};

class SignInError extends CredentialsSignin {
  constructor(code: AuthErrorCode) {
    super();
    this.code = code;
  }
}

const walletInput = z.object({ message: z.string(), signature: z.string() });

function oauthProviders(oauth: AuthDeps["oauth"]) {
  return [
    oauth.github && GitHub(oauth.github),
    // Only what's needed to identify someone: no offline access.
    oauth.twitter &&
      Twitter({
        ...oauth.twitter,
        authorization: "https://x.com/i/oauth2/authorize?scope=users.read tweet.read",
      }),
    oauth.google && Google(oauth.google),
  ].filter((provider) => !!provider);
}

/** `request` is present for /api/auth calls, which is where sign-ins complete. */
export function buildAuthConfig(deps: AuthDeps, request?: Request): NextAuthConfig {
  const currentUserId = async () =>
    request && deps.secret ? sessionUserId(request, deps.secret) : null;

  return {
    secret: deps.secret,
    session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
    pages: { signIn: "/login", error: "/login" },
    providers: [
      ...oauthProviders(deps.oauth),
      Credentials({
        id: "solana",
        name: "Solana wallet",
        credentials: { message: {}, signature: {} },
        async authorize(credentials, req) {
          if (!(await deps.withinLoginLimit(req))) throw new SignInError("RateLimited");
          const input = walletInput.safeParse(credentials);
          if (!input.success) throw new SignInError("InvalidSignature");
          const db = deps.getDb();
          const address = await verifySiws(db, input.data, deps.siws, new Date());
          if (!address) throw new SignInError("InvalidSignature");
          const identity = identityFromWallet(address);
          const result = await resolveSignIn(db, identity, await currentUserId());
          if ("error" in result) throw new SignInError(result.error);
          return { id: result.userId, name: identity.name };
        },
      }),
    ],
    callbacks: {
      async signIn({ user, account, profile }) {
        // Wallet sign-ins were fully resolved in `authorize`.
        if (account?.provider === "solana") return true;
        const provider = OAUTH_PROVIDERS.find((p) => p === account?.provider);
        if (!provider || !account?.providerAccountId || !profile) return false;

        const signedIn = await currentUserId();
        const identity = identityFromOAuth(provider, account.providerAccountId, profile);
        const result = await resolveSignIn(deps.getDb(), identity, signedIn);
        if ("error" in result) {
          return `${signedIn ? "/settings/accounts" : "/login"}?error=${result.error}`;
        }
        // Auth.js passes this same object to `jwt`, so the session gets our user id.
        user.id = result.userId;
        user.name = identity.name;
        user.image = identity.image;
        return true;
      },
      jwt({ token, user, account }) {
        if (!user) return token;
        // Keep the cookie minimal: no email, no roles.
        // `provider` records how this session began: staff must use GitHub or Google.
        return { sub: user.id, name: user.name, picture: user.image, provider: account?.provider };
      },
      session({ session, token }) {
        if (token.sub) session.user.id = token.sub;
        session.provider = typeof token.provider === "string" ? token.provider : undefined;
        return session;
      },
    },
  };
}
