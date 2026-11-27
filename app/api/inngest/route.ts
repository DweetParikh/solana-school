import { serve } from "inngest/next";
import { connection, type NextRequest } from "next/server";
import { functions } from "@/lib/jobs/functions";
import { inngest, jobsConfigured } from "@/lib/jobs/inngest";

const handler = serve({ client: inngest, functions });

/** Inngest calls this. It verifies Inngest's signature outside development. */
async function handle(method: "GET" | "POST" | "PUT", request: NextRequest, context: unknown) {
  await connection();
  if (!jobsConfigured) return new Response(null, { status: 404 });
  return handler[method](request, context);
}

export const GET = (request: NextRequest, context: unknown) => handle("GET", request, context);
export const POST = (request: NextRequest, context: unknown) => handle("POST", request, context);
export const PUT = (request: NextRequest, context: unknown) => handle("PUT", request, context);
