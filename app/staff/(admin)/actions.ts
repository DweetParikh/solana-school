"use server";

/** Every action: requireStaff → validate → transaction + audit → updateTag (SPEC §8). */
import { updateTag } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import {
  deleteRecord,
  discardDraft,
  getDraft,
  isRecordId,
  saveDraft,
  saveRecord,
  type FieldErrors,
} from "@/lib/admin/content";
import { readForm, type FormValues } from "@/lib/admin/fields";
import { staffHref } from "@/lib/admin/href";
import { findResource } from "@/lib/admin/resources";
import { grantStaff, revokeStaff, setStaffRole, StaffChangeError } from "@/lib/admin/staff";
import { uploadImage, UploadError } from "@/lib/admin/storage";
import { audit } from "@/lib/admin/audit";
import { resetFactor } from "@/lib/admin/two-factor";
import { requireStaff } from "@/lib/auth/require-staff";
import { CONTENT_TAG } from "@/lib/data/public";
import { getDb } from "@/lib/db/client";
import { DIRECT_BATCH, dispatchEmails } from "@/lib/email/dispatch";
import { pendingEmailIds } from "@/lib/email/outbox";
import { jobsConfigured } from "@/lib/jobs/inngest";
import { AnnouncementError, queueAnnouncement } from "@/lib/waitlist";

function target(resourceKey: string, recordId: string | null) {
  const resource = findResource(resourceKey);
  if (!resource || (recordId !== null && !isRecordId(resource, recordId))) notFound();
  return resource;
}

export type EditorState = {
  message?: string;
  errors?: FieldErrors;
  /** Sent back after a failed save, so nothing the admin typed is lost. */
  values?: FormValues;
  attempt?: number;
};

export async function submitContent(
  resourceKey: string,
  recordId: string | null,
  previous: EditorState,
  data: FormData,
): Promise<EditorState> {
  // Bound arguments come from the browser too, so they're checked like any input.
  const viewer = await requireStaff("mentor");
  const resource = target(resourceKey, recordId);
  const db = getDb();
  const values = readForm(await resource.fields(db), data);
  const intent = data.get("intent");
  const asDraft = recordId !== null && (intent === "draft" || intent === "preview");

  const result = asDraft
    ? await saveDraft(db, resource, recordId, values, viewer.id)
    : await saveRecord(db, resource, recordId, values, viewer.id);

  if (!result.ok) {
    return {
      message: result.message,
      errors: result.errors,
      values,
      attempt: (previous.attempt ?? 0) + 1,
    };
  }
  if (!asDraft) updateTag(CONTENT_TAG);

  const page = staffHref(`/${resource.key}/${result.id}`);
  if (intent === "preview") redirect(`${page}/preview`);
  redirect(`${page}?done=${asDraft ? "draft" : "saved"}`);
}

export async function deleteContent(resourceKey: string, recordId: string) {
  const viewer = await requireStaff("mentor");
  const resource = target(resourceKey, recordId);
  await deleteRecord(getDb(), resource, recordId, viewer.id);
  updateTag(CONTENT_TAG);
  redirect(staffHref(`/${resource.key}?done=deleted`));
}

export async function discardContentDraft(resourceKey: string, recordId: string) {
  const viewer = await requireStaff("mentor");
  const resource = target(resourceKey, recordId);
  await discardDraft(getDb(), resource, recordId, viewer.id);
  redirect(staffHref(`/${resource.key}/${recordId}?done=discarded`));
}

export async function publishDraft(resourceKey: string, recordId: string) {
  const viewer = await requireStaff("mentor");
  const resource = target(resourceKey, recordId);
  const db = getDb();
  const page = staffHref(`/${resource.key}/${recordId}`);
  const draft = await getDraft(db, resource, recordId);
  if (!draft) redirect(page);
  const result = await saveRecord(db, resource, recordId, draft.values, viewer.id);
  // The preview page shows why a draft can't be published.
  if (!result.ok) redirect(`${page}/preview?error=${encodeURIComponent(result.message)}`);
  updateTag(CONTENT_TAG);
  redirect(`${page}?done=saved`);
}

export async function uploadImageAction(data: FormData) {
  const viewer = await requireStaff("mentor");
  const file = data.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an image first." };
  try {
    const url = await uploadImage(file);
    await audit(getDb(), {
      actorId: viewer.id,
      action: "upload.image",
      entityType: "storage",
      entityId: url,
    });
    return { url };
  } catch (error) {
    if (error instanceof UploadError) return { error: error.message };
    throw error;
  }
}

// Staff & roles

const role = z.enum(["ta", "mentor"]);
const accessPage = (query: string) => staffHref(`/access?${query}`);

async function staffChange(run: () => Promise<string>) {
  let query: string;
  try {
    query = `done=${await run()}`;
  } catch (error) {
    if (!(error instanceof StaffChangeError)) throw error;
    query = `error=${encodeURIComponent(error.message)}`;
  }
  redirect(accessPage(query));
}

export async function addStaffAction(data: FormData) {
  const viewer = await requireStaff("mentor");
  const input = z
    .object({
      kind: z.enum(["email", "github"]),
      value: z.string().trim().min(1).max(254),
      role,
    })
    .safeParse(Object.fromEntries(data));
  if (
    !input.success ||
    (input.data.kind === "email" && !z.email().safeParse(input.data.value).success) ||
    (input.data.kind === "github" && !/^@?[a-z\d-]{1,39}$/i.test(input.data.value))
  ) {
    redirect(accessPage(`error=${encodeURIComponent("Enter a valid email or GitHub username.")}`));
  }

  await staffChange(async () => {
    const { kind, value } = input.data;
    const db = getDb();
    const matched = await grantStaff(db, { kind, value }, input.data.role, viewer.id);
    await audit(db, {
      actorId: viewer.id,
      action: "staff.allow",
      entityType: "staff_allowlist",
      entityId: `${kind}:${value.toLowerCase()}`,
      diff: { role: input.data.role },
    });
    return matched > 0 ? "granted" : "waiting";
  });
}

export async function changeRoleAction(data: FormData) {
  const viewer = await requireStaff("mentor");
  const input = z.object({ entryId: z.uuid(), role }).parse(Object.fromEntries(data));
  await staffChange(async () => {
    const db = getDb();
    await setStaffRole(db, input.entryId, input.role, viewer.id);
    await audit(db, {
      actorId: viewer.id,
      action: "staff.role",
      entityType: "staff_allowlist",
      entityId: input.entryId,
      diff: { role: input.role },
    });
    return "updated";
  });
}

export async function removeStaffAction(data: FormData) {
  const viewer = await requireStaff("mentor");
  const entryId = z.uuid().parse(data.get("entryId"));
  await staffChange(async () => {
    const db = getDb();
    await revokeStaff(db, entryId, viewer.id);
    await audit(db, {
      actorId: viewer.id,
      action: "staff.remove",
      entityType: "staff_allowlist",
      entityId: entryId,
    });
    return "removed";
  });
}

export async function resetAuthenticatorAction(data: FormData) {
  const viewer = await requireStaff("mentor");
  const userId = z.uuid().parse(data.get("userId"));
  await staffChange(async () => {
    // Resetting your own would let a hijacked session enrol a new device.
    if (userId === viewer.id) {
      throw new StaffChangeError("Ask another mentor to reset your authenticator.");
    }
    const db = getDb();
    await resetFactor(db, userId);
    await audit(db, {
      actorId: viewer.id,
      action: "staff.2fa_reset",
      entityType: "user",
      entityId: userId,
    });
    return "reset";
  });
}

// Waitlist and email

export async function announceAction(data: FormData) {
  const viewer = await requireStaff("mentor");
  const cohortId = z.uuid().parse(data.get("cohortId"));
  const db = getDb();
  let query: string;
  try {
    const ids = await db.transaction(async (tx) => {
      const queued = await queueAnnouncement(tx, cohortId);
      await audit(tx, {
        actorId: viewer.id,
        action: "waitlist.announce",
        entityType: "cohort",
        entityId: cohortId,
        diff: { queued: queued.length },
      });
      return queued;
    });
    await dispatchEmails(ids);
    query = `queued=${ids.length}`;
  } catch (error) {
    if (!(error instanceof AnnouncementError)) throw error;
    query = `error=${encodeURIComponent(error.message)}`;
  }
  redirect(staffHref(`/waitlist?${query}`));
}

export async function sendPendingEmailsAction() {
  const viewer = await requireStaff("mentor");
  const db = getDb();
  const ids = await pendingEmailIds(db, 500);
  await audit(db, {
    actorId: viewer.id,
    action: "email.retry",
    entityType: "email_outbox",
    diff: { count: ids.length },
  });
  await dispatchEmails(ids);
  const now = jobsConfigured ? ids.length : Math.min(ids.length, DIRECT_BATCH);
  redirect(staffHref(`/emails?started=${now}`));
}
