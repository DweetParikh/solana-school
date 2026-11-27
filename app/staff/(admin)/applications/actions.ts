"use server";

/** The review queue. TAs may comment; only mentors move an application along (SPEC §3). */
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  addComment,
  decide,
  decisions,
  markUnderReview,
  ReviewError,
} from "@/lib/admissions/review";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { dispatchEmails } from "@/lib/email/dispatch";

/** Runs a change, then returns to the application with what happened. */
async function change(id: string, run: () => Promise<string>) {
  let query: string;
  try {
    query = `done=${await run()}`;
  } catch (error) {
    if (!(error instanceof ReviewError)) throw error;
    query = `error=${encodeURIComponent(error.message)}`;
  }
  redirect(staffHref(`/applications/${id}?${query}`));
}

export async function addCommentAction(applicationId: string, data: FormData) {
  const viewer = await requireStaff("ta");
  const id = z.uuid().parse(applicationId);
  await change(id, async () => {
    await addComment(getDb(), id, viewer.id, String(data.get("body") ?? ""));
    return "commented";
  });
}

export async function markUnderReviewAction(applicationId: string) {
  const viewer = await requireStaff("mentor");
  const id = z.uuid().parse(applicationId);
  await change(id, async () => {
    await markUnderReview(getDb(), id, viewer.id);
    return "review";
  });
}

export async function decideAction(applicationId: string, data: FormData) {
  const viewer = await requireStaff("mentor");
  const id = z.uuid().parse(applicationId);
  const decision = z.enum(decisions).parse(data.get("decision"));
  await change(id, async () => {
    await dispatchEmails(await decide(getDb(), id, decision, viewer.id));
    return "decided";
  });
}
