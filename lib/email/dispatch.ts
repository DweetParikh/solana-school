/**
 * Gets queued emails sent: through Inngest when it's set up (with retries), otherwise
 * straight after the response. Anything left over stays queued and can be sent from
 * the staff area.
 */
import "server-only";
import { after } from "next/server";
import { getDb } from "@/lib/db/client";
import { env } from "@/lib/env";
import { EMAIL_QUEUED, inngest, jobsConfigured } from "@/lib/jobs/inngest";
import { deliverEmail } from "./outbox";
import { chooseSender } from "./sender";

/** Without a job runner, one request only sends this many, to stay within server time limits. */
export const DIRECT_BATCH = 40;

export const sender = () =>
  chooseSender({
    apiKey: env.RESEND_API_KEY,
    from: env.EMAIL_FROM,
    production: process.env.NODE_ENV === "production",
  });

export const deliver = (id: string) =>
  deliverEmail(getDb(), id, sender(), {
    siteUrl: env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, ""),
    discordUrl: env.NEXT_PUBLIC_DISCORD_INVITE_URL,
    secret: env.AUTH_SECRET ?? "",
  });

async function deliverDirectly(ids: string[]) {
  const real = sender().kind === "resend";
  for (const [index, id] of ids.slice(0, DIRECT_BATCH).entries()) {
    // Resend limits how fast one account may send.
    if (real && index > 0) await new Promise((resolve) => setTimeout(resolve, 600));
    try {
      await deliver(id);
    } catch (error) {
      // The reason is stored with the email; it may contain an address, so don't log it.
      console.error("email delivery failed:", error instanceof Error ? error.name : "unknown");
    }
  }
}

/** Call after the transaction that queued the emails has committed. Never throws. */
export async function dispatchEmails(ids: string[]) {
  if (ids.length === 0) return;
  if (jobsConfigured) {
    try {
      for (let start = 0; start < ids.length; start += 100) {
        await inngest.send(
          ids.slice(start, start + 100).map((outboxId) => ({
            name: EMAIL_QUEUED,
            data: { outboxId },
          })),
        );
      }
      return;
    } catch (error) {
      console.error("couldn't reach Inngest:", error instanceof Error ? error.name : "unknown");
    }
  }
  // Delivery claims each email first, so one already picked up by a job is skipped.
  after(() => deliverDirectly(ids));
}
