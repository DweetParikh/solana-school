/**
 * Gets stored webhooks processed: through Inngest when it's set up (with retries),
 * otherwise straight after the response. Failures stay listed in the staff area.
 */
import "server-only";
import { after } from "next/server";
import { getDb } from "@/lib/db/client";
import { dispatchEmails } from "@/lib/email/dispatch";
import { GITHUB_RECEIVED, inngest, jobsConfigured } from "@/lib/jobs/inngest";
import { processDelivery } from "./webhook";

export async function processNow(eventId: string) {
  try {
    const { emailIds } = await processDelivery(getDb(), eventId);
    await dispatchEmails(emailIds);
    return true;
  } catch (error) {
    console.error("GitHub event failed:", error instanceof Error ? error.name : "unknown");
    return false;
  }
}

export async function dispatchWebhook(eventId: string) {
  if (jobsConfigured) {
    try {
      await inngest.send({ name: GITHUB_RECEIVED, data: { eventId } });
      return;
    } catch (error) {
      console.error("couldn't reach Inngest:", error instanceof Error ? error.name : "unknown");
    }
  }
  after(() => processNow(eventId));
}
