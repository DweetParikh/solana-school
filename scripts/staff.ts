/**
 * Manage staff from the terminal: needed to create the first mentor.
 *
 *   pnpm staff add github <username> mentor
 *   pnpm staff add email <google-address> ta
 *   pnpm staff reset-2fa github <username>
 */
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { audit } from "../lib/admin/audit";
import { grantStaff, matchingUserIds, type StaffIdentity } from "../lib/admin/staff";
import { resetFactor } from "../lib/admin/two-factor";
import * as schema from "../lib/db/schema";

const [command, kind, value, role] = process.argv.slice(2);

const usage = `Usage:
  pnpm staff add <github|email> <value> <ta|mentor>
  pnpm staff reset-2fa <github|email> <value>`;

async function main() {
  if ((kind !== "github" && kind !== "email") || !value) throw new Error(usage);
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. See .env.example.");

  const client = postgres(url, { prepare: false, max: 1 });
  const db = drizzle(client, { schema });
  const identity: StaffIdentity = { kind, value };
  try {
    if (command === "add" && (role === "ta" || role === "mentor")) {
      const matched = await grantStaff(db, identity, role, null);
      await audit(db, {
        actorId: null,
        action: "staff.allow",
        entityType: "staff_allowlist",
        entityId: `${kind}:${value.toLowerCase()}`,
        diff: { role, via: "terminal" },
      });
      console.log(
        matched > 0
          ? `Done. ${matched} user is now a ${role}.`
          : "Added to the allowlist, but no matching user was found. Sign in on the website with that account, then run this command again.",
      );
    } else if (command === "reset-2fa") {
      const ids = await matchingUserIds(db, identity);
      for (const id of ids) {
        await resetFactor(db, id);
        await audit(db, {
          actorId: null,
          action: "staff.2fa_reset",
          entityType: "user",
          entityId: id,
          diff: { via: "terminal" },
        });
      }
      console.log(`Reset ${ids.length} authenticator(s).`);
    } else {
      throw new Error(usage);
    }
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
