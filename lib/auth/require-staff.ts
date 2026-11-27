/**
 * The security boundary of the staff area. EVERY admin page, server action and route
 * handler calls `requireStaff` itself; layouts and `proxy.ts` are not enough.
 */
import "server-only";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { staffCan, staffState, type StaffRole } from "@/lib/admin/access";
import { readStaffToken, STAFF_COOKIE } from "@/lib/admin/crypto";
import { getFactor } from "@/lib/admin/two-factor";
import { getDb } from "@/lib/db/client";
import { env } from "@/lib/env";
import { auth } from "./index";
import { getCurrentViewer } from "./require-role";

export const getStaffContext = cache(async () => {
  const viewer = await getCurrentViewer();
  if (!viewer || !env.AUTH_SECRET) {
    return { state: "signed_out" as const, viewer: null };
  }
  const [session, factor, jar] = await Promise.all([
    auth(),
    getFactor(getDb(), viewer.id),
    cookies(),
  ]);
  const proof = readStaffToken(jar.get(STAFF_COOKIE)?.value, env.AUTH_SECRET, new Date());
  return {
    state: staffState({ viewer, provider: session?.provider, factor, proof }),
    viewer,
  };
});

/** 404 unless the caller is fully signed in as staff with at least this role. */
export async function requireStaff(role: StaffRole) {
  const { state, viewer } = await getStaffContext();
  if (state !== "ready" || !viewer || !staffCan(viewer, role)) notFound();
  return viewer;
}
