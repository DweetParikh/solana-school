"use server";

/** Session materials: TAs add these as well as mentors (SPEC §5.4). */
import { redirect } from "next/navigation";
import { z } from "zod";
import { staffHref } from "@/lib/admin/href";
import { removeMaterialFile, uploadMaterialFile } from "@/lib/admin/material-files";
import { UploadError } from "@/lib/admin/storage";
import { requireStaff } from "@/lib/auth/require-staff";
import {
  addMaterial,
  deleteMaterial,
  MaterialError,
  setMaterialPublished,
} from "@/lib/coursework/materials";
import { getDb } from "@/lib/db/client";

/** Runs a change, then returns to the session with what happened. */
async function change(sessionId: string, run: () => Promise<string>) {
  let query: URLSearchParams;
  try {
    query = new URLSearchParams({ material: await run() });
  } catch (error) {
    if (!(error instanceof MaterialError) && !(error instanceof UploadError)) throw error;
    query = new URLSearchParams({ error: error.message });
  }
  redirect(staffHref(`/sessions/${sessionId}?${query}`));
}

export async function addMaterialAction(sessionId: string, data: FormData) {
  const viewer = await requireStaff("ta");
  const id = z.uuid().parse(sessionId);
  await change(id, async () => {
    const file = data.get("file");
    const upload = file instanceof File && file.size > 0 ? file : null;
    const input = {
      kind: data.get("kind"),
      title: String(data.get("title") ?? ""),
      url: String(data.get("url") ?? ""),
      published: data.get("published") === "on",
    };
    if (upload && input.url.trim()) throw new MaterialError("Add either a link or a file.");
    const path = upload ? await uploadMaterialFile(upload) : null;
    try {
      await addMaterial(getDb(), id, input, path, viewer.id);
    } catch (error) {
      if (path) await removeMaterialFile(path);
      throw error;
    }
    return "added";
  });
}

export async function publishMaterialAction(
  sessionId: string,
  materialId: string,
  published: boolean,
) {
  const viewer = await requireStaff("ta");
  const id = z.uuid().parse(sessionId);
  await change(id, async () => {
    const show = z.boolean().parse(published);
    await setMaterialPublished(getDb(), z.uuid().parse(materialId), show, viewer.id);
    return show ? "published" : "hidden";
  });
}

export async function deleteMaterialAction(sessionId: string, materialId: string) {
  const viewer = await requireStaff("ta");
  const id = z.uuid().parse(sessionId);
  await change(id, async () => {
    const path = await deleteMaterial(getDb(), z.uuid().parse(materialId), viewer.id);
    if (path) await removeMaterialFile(path);
    return "deleted";
  });
}
