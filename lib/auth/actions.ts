"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { STAFF_COOKIE } from "@/lib/admin/crypto";
import { getDb } from "@/lib/db/client";
import { unlinkAccount } from "./accounts";
import { signIn, signOut } from "./index";
import { OAUTH_PROVIDERS, SIGN_IN_PROVIDERS } from "./providers";
import { requireViewer } from "./require-role";
import { safeCallbackPath } from "./safe-redirect";

/** Starts an OAuth flow. While signed in, completing it links the account. */
export async function startOAuth(data: FormData) {
  const provider = z.enum(OAUTH_PROVIDERS).parse(data.get("provider"));
  await signIn(provider, { redirectTo: safeCallbackPath(data.get("callbackUrl")) });
}

export async function signOutAction() {
  (await cookies()).delete(STAFF_COOKIE);
  await signOut({ redirectTo: "/" });
}

export async function unlinkAction(data: FormData) {
  const viewer = await requireViewer("/settings/accounts");
  const provider = z.enum(SIGN_IN_PROVIDERS).parse(data.get("provider"));
  const result = await unlinkAccount(getDb(), viewer.id, provider);
  redirect("error" in result ? `/settings/accounts?error=${result.error}` : "/settings/accounts");
}
