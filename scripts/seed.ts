import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../lib/db/schema";
import { seedDatabase } from "../lib/db/seed";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set. See .env.example.");

const client = postgres(url, { prepare: false, max: 1 });

seedDatabase(drizzle(client, { schema }), {
  discordUrl: process.env.NEXT_PUBLIC_DISCORD_INVITE_URL || "https://discord.gg/nZqAVPbcA",
})
  .then(() => console.log("Seed complete."))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => client.end());
