/** Reads the user id from the session cookie of an incoming request. */
import { getToken } from "next-auth/jwt";

export async function sessionUserId(request: Request, secret: string) {
  const protocol =
    request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  const token = await getToken({
    req: request,
    secret,
    // On https only the __Secure- cookie counts: a subdomain can't forge that name.
    secureCookie: protocol.startsWith("https"),
  });
  return token?.sub ?? null;
}
