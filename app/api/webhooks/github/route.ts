/**
 * GitHub calls this (SPEC §6.5). Anyone can send a request here, so nothing is trusted
 * until the signature matches the App's webhook secret.
 */
import { connection } from "next/server";
import { getDb } from "@/lib/db/client";
import { dispatchWebhook } from "@/lib/github/dispatch";
import { webhookSettings } from "@/lib/github/server";
import { receiveDelivery } from "@/lib/github/webhook";

/** Pull request events are tens of kilobytes. */
const MAX_CHARACTERS = 2_000_000;

export async function POST(request: Request) {
  await connection();
  const settings = webhookSettings();
  if (!settings) return new Response(null, { status: 404 });
  // An announced oversize body is refused before it's read.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_CHARACTERS) {
    return new Response("Too large", { status: 413 });
  }
  const rawBody = await request.text();
  if (rawBody.length > MAX_CHARACTERS) return new Response("Too large", { status: 413 });

  const result = await receiveDelivery(
    getDb(),
    {
      rawBody,
      signature: request.headers.get("x-hub-signature-256"),
      deliveryId: request.headers.get("x-github-delivery"),
      event: request.headers.get("x-github-event"),
    },
    settings,
  );
  if (result.eventId) await dispatchWebhook(result.eventId);
  return new Response(result.message, { status: result.status });
}
