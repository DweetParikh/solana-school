"use server";

/** Booking links: a TA sets their own, a mentor anyone's (SPEC §5.4). */
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { staffHref } from "@/lib/admin/href";
import { requireStaff } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { OfficeHoursError, saveCalLink } from "@/lib/office-hours";

export async function saveCalLinkAction(userId: string, data: FormData) {
  const viewer = await requireStaff("ta");
  const target = z.uuid().parse(userId);
  if (target !== viewer.id && viewer.staffRole !== "mentor") notFound();
  let query = new URLSearchParams({ done: "saved" });
  try {
    await saveCalLink(getDb(), target, String(data.get("calLink") ?? "").slice(0, 300), viewer.id);
  } catch (error) {
    if (!(error instanceof OfficeHoursError)) throw error;
    query = new URLSearchParams({ error: error.message });
  }
  redirect(staffHref(`/office-hours?${query}`));
}
