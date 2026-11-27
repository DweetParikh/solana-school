"use server";

/** Assignments: TAs create and edit these as well as mentors (SPEC §5.4). */
import { redirect } from "next/navigation";
import { z } from "zod";
import { deleteRecord, saveRecord } from "@/lib/admin/content";
import { readForm } from "@/lib/admin/fields";
import { staffHref } from "@/lib/admin/href";
import { AssignmentRuleError, assignments } from "@/lib/admin/resources/assignments";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import type { EditorState } from "../actions";

export async function saveAssignmentAction(
  assignmentId: string | null,
  previous: EditorState,
  data: FormData,
): Promise<EditorState> {
  const viewer = await requireStaff("ta");
  const id = z.uuid().nullable().parse(assignmentId);
  const db = getDb();
  const values = readForm(await assignments.fields(db), data);
  const failed = (message: string, errors = {}): EditorState => ({
    message,
    errors,
    values,
    attempt: (previous.attempt ?? 0) + 1,
  });

  let result;
  try {
    result = await saveRecord(db, assignments, id, values, viewer.id);
  } catch (error) {
    if (error instanceof AssignmentRuleError) return failed(error.message);
    throw error;
  }
  if (!result.ok) return failed(result.message, result.errors);
  redirect(staffHref(`/assignments/${result.id}?done=saved`));
}

export async function deleteAssignmentAction(assignmentId: string) {
  const viewer = await requireStaff("ta");
  const id = z.uuid().parse(assignmentId);
  try {
    await deleteRecord(getDb(), assignments, id, viewer.id);
  } catch (error) {
    if (!(error instanceof AssignmentRuleError)) throw error;
    redirect(staffHref(`/assignments/${id}?error=${encodeURIComponent(error.message)}`));
  }
  redirect(staffHref("/assignments?done=deleted"));
}
