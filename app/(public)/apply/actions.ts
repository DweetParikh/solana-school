"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { saveApplication } from "@/lib/admissions/applications";
import {
  readApplicationForm,
  type ApplicationErrors,
  type ApplicationValues,
} from "@/lib/admissions/fields";
import { requireViewer } from "@/lib/auth/require-role";
import { getDb } from "@/lib/db/client";
import { dispatchEmails } from "@/lib/email/dispatch";
import { withinLimit } from "@/lib/ratelimit";

export type ApplyState = {
  message?: string;
  ok?: boolean;
  errors?: ApplicationErrors;
  /** Sent back so nothing typed is lost. */
  values?: ApplicationValues;
  attempt?: number;
};

export async function submitApplication(
  cohortId: string,
  previous: ApplyState,
  data: FormData,
): Promise<ApplyState> {
  // The applicant is always the signed-in user; the form can't name anyone else.
  const viewer = await requireViewer("/apply");
  const values = readApplicationForm(data);
  const reply = (message: string, extra: Partial<ApplyState> = {}): ApplyState => ({
    message,
    values,
    attempt: (previous.attempt ?? 0) + 1,
    ...extra,
  });

  if (!(await withinLimit("application", viewer.id))) {
    return reply("Too many attempts. Wait a few minutes and try again.");
  }
  const result = await saveApplication(getDb(), {
    userId: viewer.id,
    // A bound argument comes from the browser too.
    cohortId: z.uuid().parse(cohortId),
    values,
    intent: data.get("intent") === "draft" ? "draft" : "submit",
  });
  if (!result.ok) return reply(result.message, { errors: result.errors });

  if (result.status === "draft") {
    return reply("Draft saved. It isn't sent until you submit it.", { ok: true });
  }
  await dispatchEmails(result.emailIds);
  redirect(`/dashboard?done=${result.emailIds.length > 0 ? "applied" : "updated"}`);
}
