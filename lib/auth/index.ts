import "server-only";
import NextAuth from "next-auth";
import { getDb } from "@/lib/db/client";
import { env } from "@/lib/env";
import { withinLimit } from "@/lib/ratelimit";
import { clientIp } from "@/lib/request-ip";
import { buildAuthConfig } from "./config";
import { oauthKeys, siwsConfig } from "./env";

export const { handlers, auth, signIn, signOut } = NextAuth((request) =>
  buildAuthConfig(
    {
      getDb,
      secret: env.AUTH_SECRET,
      siws: siwsConfig,
      oauth: oauthKeys,
      withinLoginLimit: (req) => withinLimit("login", clientIp(req.headers)),
    },
    request,
  ),
);
