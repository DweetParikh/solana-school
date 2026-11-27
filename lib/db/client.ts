import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { db?: PostgresJsDatabase<typeof schema> };

/** Lazy so that pages which never touch the database work without DATABASE_URL. */
export function getDb() {
  if (!globalForDb.db) {
    if (!env.DATABASE_URL) throw new Error("DATABASE_URL is not set. See .env.example.");
    // `prepare: false` is required by Supabase's transaction-mode pooler.
    // Small pool: build workers share the Supabase session pooler's connection limit.
    const client = postgres(env.DATABASE_URL, { prepare: false, max: 2, idle_timeout: 20 });
    globalForDb.db = drizzle(client, { schema });
  }
  return globalForDb.db;
}
