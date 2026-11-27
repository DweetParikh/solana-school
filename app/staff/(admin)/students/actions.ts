"use server";

/** Graduation. Only mentors (SPEC §5.4, §6.6). */
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { GraduationError, setGraduated } from "@/lib/coursework/graduation";
import { CONTENT_TAG } from "@/lib/data/public";
import { getDb } from "@/lib/db/client";

export async function setGraduatedAction(cohortId: string, userId: string, graduated: boolean) {
  const viewer = await requireStaff("mentor");
  const input = {
    cohortId: z.uuid().parse(cohortId),
    userId: z.uuid().parse(userId),
    graduated: z.boolean().parse(graduated),
  };
  const query = new URLSearchParams({ class: input.cohortId });
  try {
    await setGraduated(getDb(), { ...input, actorId: viewer.id });
    query.set("done", input.graduated ? "graduated" : "undone");
  } catch (error) {
    if (!(error instanceof GraduationError)) throw error;
    query.set("error", error.message);
  }
  // Alumni profiles show which classes someone graduated from.
  updateTag(CONTENT_TAG);
  redirect(staffHref(`/students?${query}`));
}
