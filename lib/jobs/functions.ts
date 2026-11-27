import "server-only";
import { z } from "zod";
import { deliver } from "@/lib/email/dispatch";
import { EMAIL_QUEUED, inngest } from "./inngest";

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

export const functions = [sendEmail];
