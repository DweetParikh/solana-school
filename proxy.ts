/**
 * Early redirect for signed-out visitors (SPEC §4.4). It only checks the session cookie;
 * each page and action checks again against the database with `requireViewer`.
 */
import { NextResponse, type NextRequest } from "next/server";
import { sessionUserId } from "@/lib/auth/session-token";
import { env } from "@/lib/env";

export async function proxy(request: NextRequest) {
  if (env.AUTH_SECRET && (await sessionUserId(request, env.AUTH_SECRET))) {
    return NextResponse.next();
  }
  const login = new URL("/login", request.url);
  login.searchParams.set("callbackUrl", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = { matcher: ["/dashboard/:path*", "/settings/:path*"] };
