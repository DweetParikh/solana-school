/**
 * Uploaded materials go to a PRIVATE Supabase Storage bucket named "materials". The only
 * way in is a link that lasts a minute, made after the permission check.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { env } from "@/lib/env";
import { MAX_IMAGE_BYTES as MAX_FILE_BYTES, sniffMaterial } from "./image-type";
import { UploadError, uploadsConfigured } from "./storage";

const BUCKET = "materials";
const LINK_SECONDS = 60;

function storage(path: string, init: RequestInit & { headers?: Record<string, string> } = {}) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY!;
  return fetch(`${env.SUPABASE_URL!.replace(/\/$/, "")}/storage/v1${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, ...init.headers },
    signal: AbortSignal.timeout(20_000),
  });
}

export async function uploadMaterialFile(file: File) {
  if (!uploadsConfigured()) throw new UploadError("File uploads aren't set up yet. Use a link.");
  if (file.size > MAX_FILE_BYTES) throw new UploadError("Files must be 4 MB or smaller.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffMaterial(bytes, file.name);
  if (!kind) throw new UploadError("Use a PDF, ZIP, PowerPoint, Word or image file.");

  // A public bucket would let anyone with the address skip the permission check.
  const bucket = await storage(`/bucket/${BUCKET}`);
  if (!bucket.ok) {
    throw new UploadError(`Create a private bucket named "${BUCKET}" in Supabase Storage first.`);
  }
  if (((await bucket.json()) as { public?: boolean }).public !== false) {
    throw new UploadError(`Make the "${BUCKET}" bucket private in Supabase first.`);
  }

  const name = `${randomUUID()}.${kind.extension}`;
  const response = await storage(`/object/${BUCKET}/${name}`, {
    method: "POST",
    headers: { "Content-Type": kind.type },
    body: bytes,
  });
  if (!response.ok) {
    console.error("material upload failed with status", response.status);
    throw new UploadError(`The upload failed (${response.status}).`);
  }
  return `${BUCKET}/${name}`;
}

/** A download link that expires, or null if Storage can't provide one. */
export async function signedMaterialUrl(storagePath: string, title: string) {
  if (!uploadsConfigured()) return null;
  const response = await storage(`/object/sign/${storagePath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: LINK_SECONDS }),
  });
  if (!response.ok) return null;
  const { signedURL } = (await response.json()) as { signedURL?: string };
  if (!signedURL?.startsWith("/")) return null;
  const url = new URL(`${env.SUPABASE_URL!.replace(/\/$/, "")}/storage/v1${signedURL}`);
  const extension = storagePath.slice(storagePath.lastIndexOf("."));
  url.searchParams.set(
    "download",
    `${title.replace(/[^\w .-]+/g, "").trim() || "file"}${extension}`,
  );
  return url.toString();
}

/** Best effort: an orphaned private file does no harm. */
export async function removeMaterialFile(storagePath: string) {
  if (!uploadsConfigured()) return;
  try {
    await storage(`/object/${storagePath}`, { method: "DELETE" });
  } catch (error) {
    console.error("couldn't remove a file:", error instanceof Error ? error.name : "unknown");
  }
}
