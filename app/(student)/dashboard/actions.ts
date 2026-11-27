"use server";

/**
 * What students and alumni change about themselves. The user is always the signed-in one;
 * the lib functions check their place in the class.
 */
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { readForm, type Field, type FormValues } from "@/lib/admin/fields";
import { requireViewer } from "@/lib/auth/require-role";
import {
  CommunityError,
  leaveProject,
  saveProfile,
  saveProject,
  saveReview,
} from "@/lib/community/community";
import { profileFields, projectFields, reviewFields } from "@/lib/community/forms";
import { studentPlaces } from "@/lib/coursework/places";
import { CONTENT_TAG } from "@/lib/data/public";
import { getDb } from "@/lib/db/client";
import { withinLimit } from "@/lib/ratelimit";
import { setLeaderboardOptOut } from "@/lib/rewards/leaderboard";
import type { MemberFormState } from "./state";

const TOO_FAST = "Too many attempts. Wait a few minutes and try again.";

const refused = (
  previous: MemberFormState,
  values: FormValues,
  message: string,
  errors: Record<string, string> = {},
): MemberFormState => ({ message, errors, values, attempt: (previous.attempt ?? 0) + 1 });

/** Text with blank meaning "not set", as the schemas expect. */
const blankToNull = (value: FormValues[string] | undefined) =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const trimmed = (value: FormValues[string] | undefined) =>
  typeof value === "string" ? value.trim() : "";
const lines = (value: FormValues[string] | undefined) =>
  trimmed(value)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** Runs a save, turning refusals meant for the person into a form message. */
async function attempt<T>(
  previous: MemberFormState,
  fields: Field[],
  data: FormData,
  limit: "profile" | "review" | "project",
  run: (values: FormValues, userId: string) => Promise<T>,
): Promise<{ result: T } | { state: MemberFormState }> {
  const viewer = await requireViewer("/dashboard");
  const values = readForm(fields, data);
  if (!(await withinLimit(limit, viewer.id))) {
    return { state: refused(previous, values, TOO_FAST) };
  }
  try {
    return { result: await run(values, viewer.id) };
  } catch (error) {
    if (!(error instanceof CommunityError)) throw error;
    return { state: refused(previous, values, error.message, error.errors) };
  }
}

/** The class in the address bar, kept only if it's a plain slug. */
async function classQuery(userId: string, cohortId: string) {
  const place = (await studentPlaces(getDb(), userId)).find((p) => p.cohortId === cohortId);
  return place ? `class=${encodeURIComponent(place.slug)}&` : "";
}

export async function saveReviewAction(
  cohortId: string,
  previous: MemberFormState,
  data: FormData,
): Promise<MemberFormState> {
  const viewer = await requireViewer("/dashboard/review");
  const id = z.uuid().parse(cohortId);
  const outcome = await attempt(previous, reviewFields, data, "review", (values, userId) =>
    saveReview(getDb(), userId, id, {
      authorName: trimmed(values.authorName),
      body: trimmed(values.body),
    }),
  );
  if ("state" in outcome) return outcome.state;
  // An edited review leaves the public wall until it's approved again.
  updateTag(CONTENT_TAG);
  redirect(`/dashboard/review?${await classQuery(viewer.id, id)}done=${outcome.result}`);
}

export async function saveProfileAction(
  previous: MemberFormState,
  data: FormData,
): Promise<MemberFormState> {
  const outcome = await attempt(previous, profileFields, data, "profile", (values, userId) =>
    saveProfile(getDb(), userId, {
      name: trimmed(values.name),
      handle: trimmed(values.handle),
      headline: trimmed(values.headline),
      currentRole: blankToNull(values.currentRole),
      currentCompanyOrProject: blankToNull(values.currentCompanyOrProject),
      bio: trimmed(values.bio),
      links: lines(values.links),
      visible: values.visible === true,
    }),
  );
  if ("state" in outcome) return outcome.state;
  updateTag(CONTENT_TAG);
  redirect("/dashboard/profile?done=saved");
}

export async function saveProjectAction(
  cohortId: string,
  previous: MemberFormState,
  data: FormData,
): Promise<MemberFormState> {
  const viewer = await requireViewer("/dashboard/demo");
  const id = z.uuid().parse(cohortId);
  const intent = data.get("intent") === "submit" ? "submit" : "draft";
  // The teammate choices don't affect how the form is read, so none are needed here.
  const outcome = await attempt(previous, projectFields([]), data, "project", (values, userId) =>
    saveProject(
      getDb(),
      userId,
      id,
      {
        title: trimmed(values.title),
        tagline: trimmed(values.tagline),
        description: trimmed(values.description),
        videoUrl: blankToNull(values.videoUrl),
        githubUrl: blankToNull(values.githubUrl),
        liveUrl: blankToNull(values.liveUrl),
        teammateIds: Array.isArray(values.teammateIds) ? values.teammateIds : [],
      },
      intent,
    ),
  );
  if ("state" in outcome) return outcome.state;
  redirect(`/dashboard/demo?${await classQuery(viewer.id, id)}done=${outcome.result}`);
}

export async function leaveProjectAction(cohortId: string) {
  const viewer = await requireViewer("/dashboard/demo");
  const id = z.uuid().parse(cohortId);
  let query = "done=left";
  try {
    await leaveProject(getDb(), viewer.id, id);
  } catch (error) {
    if (!(error instanceof CommunityError)) throw error;
    query = `error=${encodeURIComponent(error.message)}`;
  }
  redirect(`/dashboard/demo?${await classQuery(viewer.id, id)}${query}`);
}

export async function setOptOutAction(optOut: boolean) {
  const viewer = await requireViewer("/dashboard/leaderboard");
  await setLeaderboardOptOut(getDb(), viewer.id, z.boolean().parse(optOut));
  redirect("/dashboard/leaderboard");
}
