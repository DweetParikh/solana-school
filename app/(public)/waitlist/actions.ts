"use server";

// Public on purpose: the signed token in the link is what authorises the change.
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { readLinkToken, type LinkPurpose } from "@/lib/email/tokens";
import { env } from "@/lib/env";
import { confirmWaitlist, unsubscribeWaitlist } from "@/lib/waitlist";

async function apply(
  data: FormData,
  purpose: LinkPurpose,
  change: (db: ReturnType<typeof getDb>, id: string) => Promise<boolean>,
  page: string,
) {
  const id = env.AUTH_SECRET
    ? readLinkToken(env.AUTH_SECRET, purpose, data.get("token"), new Date())
    : null;
  const done = id ? await change(getDb(), id) : false;
  redirect(`${page}?result=${done ? "done" : "invalid"}`);
}

export async function confirmAction(data: FormData) {
  await apply(data, "waitlist-confirm", confirmWaitlist, "/waitlist/confirm");
}

export async function unsubscribeAction(data: FormData) {
  await apply(data, "waitlist-unsubscribe", unsubscribeWaitlist, "/waitlist/unsubscribe");
}
