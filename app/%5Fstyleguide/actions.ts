"use server";

import type { WaitlistState } from "@/components/brand/waitlist-form";

export async function demoWaitlist(): Promise<WaitlistState> {
  return { status: "success", message: "Styleguide demo. Nothing was saved." };
}
