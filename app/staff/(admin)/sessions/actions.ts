"use server";

/** Sessions and attendance: TAs run these as well as mentors (SPEC §5.4). */
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { deleteRecord, saveRecord } from "@/lib/admin/content";
import { readForm } from "@/lib/admin/fields";
import { staffHref } from "@/lib/admin/href";
import { classSessions, SessionRuleError } from "@/lib/admin/resources/sessions";
import { requireStaff } from "@/lib/auth/require-staff";
import { CONTENT_TAG } from "@/lib/data/public";
import { getDb } from "@/lib/db/client";
import {
  AttendanceError,
  attendanceStatuses,
  markAttendance,
  type Mark,
} from "@/lib/schedule/attendance";
import type { EditorState } from "../actions";

export async function saveSessionAction(
  sessionId: string | null,
  previous: EditorState,
  data: FormData,
): Promise<EditorState> {
  const viewer = await requireStaff("ta");
  const id = z.uuid().nullable().parse(sessionId);
  const db = getDb();
  const values = readForm(await classSessions.fields(db), data);
  const failed = (message: string, errors = {}): EditorState => ({
    message,
    errors,
    values,
    attempt: (previous.attempt ?? 0) + 1,
  });

  let result;
  try {
    result = await saveRecord(db, classSessions, id, values, viewer.id);
  } catch (error) {
    if (error instanceof SessionRuleError) return failed(error.message);
    throw error;
  }
  if (!result.ok) return failed(result.message, result.errors);
  updateTag(CONTENT_TAG);
  redirect(staffHref(`/sessions/${result.id}?done=saved`));
}

export async function deleteSessionAction(sessionId: string) {
  const viewer = await requireStaff("ta");
  const id = z.uuid().parse(sessionId);
  try {
    await deleteRecord(getDb(), classSessions, id, viewer.id);
  } catch (error) {
    if (!(error instanceof SessionRuleError)) throw error;
    redirect(staffHref(`/sessions/${id}?error=${encodeURIComponent(error.message)}`));
  }
  updateTag(CONTENT_TAG);
  redirect(staffHref("/sessions?done=deleted"));
}

const status = z.enum(["", ...attendanceStatuses]);

export async function saveAttendanceAction(sessionId: string, data: FormData) {
  const viewer = await requireStaff("ta");
  const id = z.uuid().parse(sessionId);
  // Only rows the TA changed are applied, so a check-in made while the page was open stays.
  const marks: Mark[] = [];
  for (const [key, value] of data.entries()) {
    if (!key.startsWith("status:")) continue;
    const userId = z.uuid().parse(key.slice("status:".length));
    const chosen = status.parse(value);
    if (chosen !== status.parse(data.get(`was:${userId}`) ?? "")) {
      marks.push({ userId, status: chosen || null });
    }
  }

  let query: string;
  try {
    query = `saved=${await markAttendance(getDb(), id, marks, viewer.id)}`;
  } catch (error) {
    if (!(error instanceof AttendanceError)) throw error;
    query = `error=${encodeURIComponent(error.message)}`;
  }
  redirect(staffHref(`/sessions/${id}/attendance?${query}`));
}
