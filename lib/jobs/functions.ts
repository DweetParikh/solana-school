import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { deliver } from "@/lib/email/dispatch";
import { processDelivery } from "@/lib/github/webhook";
import { EMAIL_QUEUED, GITHUB_RECEIVED, inngest } from "./inngest";

/**
 * `email.send` (SPEC §8). An announcement is one of these per recipient, so a failure
 * retries only that address; the throttle spreads a large batch out.
 */
const sendEmail = inngest.createFunction(
  {
    id: "email-send",
    triggers: [{ event: EMAIL_QUEUED }],
    retries: 4,
    throttle: { limit: 2, period: "1s" },
  },
  async ({ event, step }) => {
    // Only an id is accepted: the recipient and content come from our own database.
    const { outboxId } = z.object({ outboxId: z.uuid() }).parse(event.data);
    return step.run("deliver", () => deliver(outboxId));
  },
);

/** `github.pr` (SPEC §8): applies one stored GitHub event. */
const githubEvent = inngest.createFunction(
  { id: "github-pr", triggers: [{ event: GITHUB_RECEIVED }], retries: 4 },
  async ({ event, step }) => {
    const { eventId } = z.object({ eventId: z.uuid() }).parse(event.data);
    const { emailIds, outcome } = await step.run("apply", () => processDelivery(getDb(), eventId));
    if (emailIds.length > 0) {
      await step.sendEvent(
        "send-emails",
        emailIds.map((outboxId) => ({ name: EMAIL_QUEUED, data: { outboxId } })),
      );
    }
    return outcome;
  },
);

export const functions = [sendEmail, githubEvent];
