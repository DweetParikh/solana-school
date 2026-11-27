import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./db/queries/public";
import * as s from "./db/schema";

export const waitlistInput = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  cohortId: z.uuid().optional(),
});

/** Adding an address twice is a no-op, so the response never reveals who has signed up. */
export async function addToWaitlist(db: Db, input: z.infer<typeof waitlistInput>) {
  let cohortId: string | null = null;
  if (input.cohortId) {
    const cohort = await db.query.cohorts.findFirst({
      columns: { id: true },
      where: eq(s.cohorts.id, input.cohortId),
    });
    cohortId = cohort?.id ?? null;
  }
  await db.insert(s.waitlistEmails).values({ email: input.email, cohortId }).onConflictDoNothing();
}
