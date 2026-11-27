/**
 * The server-side checks every protected page, action and route must call.
 * `proxy.ts` only redirects early; it is not the security boundary.
 */
import "server-only";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { env } from "@/lib/env";
import { auth } from "./index";
import { getViewer, hasRole, type Role } from "./roles";

/** The signed-in user as the database sees them now, or null. Cached per request. */
export const getCurrentViewer = cache(async () => {
  // Always per request. Without this, a build that lacks AUTH_SECRET would
  // prerender the signed-out result into every page.
  await connection();
  if (!env.AUTH_SECRET) return null;
  const session = await auth();
  return session?.user?.id ? getViewer(getDb(), session.user.id) : null;
});

export async function requireViewer(returnTo = "/dashboard") {
  const viewer = await getCurrentViewer();
  if (!viewer) redirect(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
  return viewer;
}

/** 404s rather than saying "forbidden", so protected areas don't advertise themselves. */
export async function requireRole(role: Role, options: { cohortId?: string } = {}) {
  const viewer = await getCurrentViewer();
  if (!viewer || !hasRole(viewer, role, options)) notFound();
  return viewer;
}
