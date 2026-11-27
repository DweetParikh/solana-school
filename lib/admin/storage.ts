/** Site images go to the Supabase Storage bucket named "public" (SPEC §6.15). */
import "server-only";
import { randomUUID } from "node:crypto";
import { env } from "@/lib/env";
import { MAX_IMAGE_BYTES, sniffImage } from "./image-type";

const BUCKET = "public";

export const uploadsConfigured = () => Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);

export class UploadError extends Error {}

export async function uploadImage(file: File) {
  if (!uploadsConfigured()) throw new UploadError("Image uploads aren't set up yet.");
  if (file.size > MAX_IMAGE_BYTES) throw new UploadError("Images must be 4 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) throw new UploadError("Use a PNG, JPEG, WebP or GIF image.");

  const base = env.SUPABASE_URL!.replace(/\/$/, "");
  const path = `${BUCKET}/${randomUUID()}.${kind.extension}`;
  const key = env.SUPABASE_SERVICE_ROLE_KEY!;
  const response = await fetch(`${base}/storage/v1/object/${path}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": kind.type },
    body: bytes,
  });
  if (!response.ok) {
    console.error("image upload failed with status", response.status);
    throw new UploadError(
      `The upload failed (${response.status}). Check that a public bucket named "${BUCKET}" exists.`,
    );
  }
  return `${base}/storage/v1/object/public/${path}`;
}
