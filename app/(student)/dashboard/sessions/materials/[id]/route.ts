/** Checks permission, then sends the browser to a download link that expires in a minute. */
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { signedMaterialUrl } from "@/lib/admin/material-files";
import { requireViewer } from "@/lib/auth/require-role";
import { getStaffContext } from "@/lib/auth/require-staff";
import { resolveDownload } from "@/lib/coursework/materials";
import { getDb } from "@/lib/db/client";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer("/dashboard/sessions");
  if (!z.uuid().safeParse(id).success) notFound();
  const { state } = await getStaffContext();
  const file = await resolveDownload(getDb(), {
    userId: viewer.id,
    materialId: id,
    verifiedStaff: state === "ready",
  });
  const url = file && (await signedMaterialUrl(file.storagePath, file.title));
  if (!url) notFound();
  redirect(url);
}
