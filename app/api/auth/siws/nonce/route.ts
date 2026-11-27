import { siwsConfig } from "@/lib/auth/env";
import { createSiwsChallenge } from "@/lib/auth/siws";
import { getDb } from "@/lib/db/client";
import { withinLimit } from "@/lib/ratelimit";
import { clientIp } from "@/lib/request-ip";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (!(await withinLimit("siwsNonce", clientIp(request.headers)))) {
    return Response.json({ error: "RateLimited" }, { status: 429, headers });
  }
  return Response.json(await createSiwsChallenge(getDb(), siwsConfig, new Date()), { headers });
}
