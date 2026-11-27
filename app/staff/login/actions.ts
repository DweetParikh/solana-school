"use server";

import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { audit } from "@/lib/admin/audit";
import { createStaffToken, STAFF_COOKIE, STAFF_SESSION_SECONDS } from "@/lib/admin/crypto";
import { staffHref } from "@/lib/admin/href";
import { verifyStaffCode } from "@/lib/admin/two-factor";
import { getStaffContext } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { env } from "@/lib/env";
import { withinLimit } from "@/lib/ratelimit";
import { clientIp } from "@/lib/request-ip";

export type CodeState = { error?: string };

/** The second sign-in step, which also completes first-time enrolment. */
export async function submitStaffCode(_: CodeState, data: FormData): Promise<CodeState> {
  const { state, viewer } = await getStaffContext();
  // Only allowlisted staff who used GitHub or Google may even try a code.
  if (!viewer || (state !== "needs_code" && state !== "needs_enrolment")) notFound();
  if (!env.AUTH_SECRET || !env.ENCRYPTION_KEY) return { error: "Not configured." };

  const ip = clientIp(await headers());
  const [userOk, ipOk] = await Promise.all([
    withinLimit("staffCode", `user:${viewer.id}`),
    withinLimit("staffCode", `ip:${ip}`),
  ]);
  if (!userOk || !ipOk) return { error: "Too many attempts. Try again in a few minutes." };

  const db = getDb();
  const code = String(data.get("code") ?? "").replace(/\s/g, "");
  const factorId = await verifyStaffCode(db, viewer.id, code, env.ENCRYPTION_KEY, new Date());
  const entry = { actorId: viewer.id, entityType: "user", entityId: viewer.id, ip };
  if (!factorId) {
    await audit(db, { ...entry, action: "staff.login_failed" });
    return { error: "That code didn't work. Wait for a new one and try again." };
  }

  if (state === "needs_enrolment") await audit(db, { ...entry, action: "staff.2fa_enrolled" });
  await audit(db, { ...entry, action: "staff.login" });

  const expires = Date.now() + STAFF_SESSION_SECONDS * 1000;
  (await cookies()).set(
    STAFF_COOKIE,
    createStaffToken({ userId: viewer.id, factorId, expires }, env.AUTH_SECRET),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: env.NEXT_PUBLIC_SITE_URL.startsWith("https:"),
      path: "/",
      maxAge: STAFF_SESSION_SECONDS,
    },
  );
  redirect(staffHref());
}
