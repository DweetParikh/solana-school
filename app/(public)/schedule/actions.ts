"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireViewer } from "@/lib/auth/require-role";
import { getStaffContext } from "@/lib/auth/require-staff";
import { getDb } from "@/lib/db/client";
import { withinLimit } from "@/lib/ratelimit";
import { checkIn, resolveJoinLink } from "@/lib/schedule/access";
import { resetCalendarToken } from "@/lib/schedule/feed";

/** Where to come back to. Only these two, whatever the browser sends. */
const page = z.enum(["/schedule", "/dashboard"]);

const back = (from: string, notice: string) => `${page.parse(from)}?notice=${notice}`;

/** SPEC §6.3: the link is looked up on click, then we send the browser to it. */
export async function getJoinLink(sessionId: string, from: string) {
  const viewer = await requireViewer(page.parse(from));
  if (!(await withinLimit("joinLink", viewer.id))) redirect(back(from, "slow_down"));
  const { state } = await getStaffContext();
  const result = await resolveJoinLink(getDb(), {
    userId: viewer.id,
    sessionId: z.uuid().parse(sessionId),
    verifiedStaff: state === "ready",
  });
  redirect(result.ok ? result.url : back(from, result.reason));
}

export async function checkInAction(sessionId: string, from: string) {
  const viewer = await requireViewer(page.parse(from));
  if (!(await withinLimit("checkIn", viewer.id))) redirect(back(from, "slow_down"));
  const result = await checkIn(getDb(), {
    userId: viewer.id,
    sessionId: z.uuid().parse(sessionId),
  });
  redirect(back(from, result));
}

export async function resetCalendarAction() {
  const viewer = await requireViewer("/schedule");
  await resetCalendarToken(getDb(), viewer.id);
  redirect("/schedule?notice=calendar_reset");
}
