"use server";

import { headers } from "next/headers";
import type { WaitlistState } from "@/components/brand/waitlist-form";
import { getDb } from "@/lib/db/client";
import { withinLimit } from "@/lib/ratelimit";
import { clientIp } from "@/lib/request-ip";
import { addToWaitlist, waitlistInput } from "@/lib/waitlist";

// Public on purpose: no role check. Phase 7 adds the double opt-in confirmation email.
export async function joinWaitlist(_: WaitlistState, data: FormData): Promise<WaitlistState> {
  const parsed = waitlistInput.safeParse({
    email: data.get("email"),
    cohortId: data.get("cohortId") ?? undefined,
  });
  if (!parsed.success) return { status: "error", message: "Enter a valid email address." };

  const ip = clientIp(await headers());

  try {
    if (!(await withinLimit("waitlist", ip))) {
      return { status: "error", message: "Too many attempts. Try again in a few minutes." };
    }
    await addToWaitlist(getDb(), parsed.data);
  } catch (error) {
    // Log the error type only: database errors can include the submitted address.
    console.error("waitlist signup failed:", error instanceof Error ? error.name : "unknown");
    return { status: "error", message: "Something went wrong. Please try again." };
  }
  return { status: "success", message: "You're on the list." };
}
