/**
 * Early checks on protected routes (SPEC §4.4). Pages and actions check again against
 * the database: `requireViewer` for students, `requireStaff` for the staff area.
 */
import { NextResponse, type NextRequest } from "next/server";
import { readStaffToken, STAFF_COOKIE } from "@/lib/admin/crypto";
import { matchStaffRoute } from "@/lib/admin/path-rules";
import { sessionUserId } from "@/lib/auth/session-token";
import { env } from "@/lib/env";

/** Renders the ordinary 404 page, with a real 404 status. */
const notFound = (request: NextRequest) =>
  NextResponse.rewrite(new URL("/_no-such-page", request.url));

const signedInUser = async (request: NextRequest) =>
  env.AUTH_SECRET ? sessionUserId(request, env.AUTH_SECRET) : null;

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const route = matchStaffRoute(pathname, env.STAFF_PATH);

  if (route.kind === "hidden") return notFound(request);

  if (route.kind === "staff") {
    if (!route.isLogin) {
      // Everyone without a completed second step gets the same 404 as any wrong URL.
      const userId = await signedInUser(request);
      const proof =
        env.AUTH_SECRET &&
        readStaffToken(request.cookies.get(STAFF_COOKIE)?.value, env.AUTH_SECRET, new Date());
      if (!userId || !proof || proof.userId !== userId) return notFound(request);
    }
    const target = new URL(route.internal + search, request.url);
    const response =
      route.internal === pathname ? NextResponse.next() : NextResponse.rewrite(target);
    // Only on pages that are meant to be reached: on a 404 it would give the area away.
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  if (/^\/(dashboard|settings)(\/|$)/.test(pathname) && !(await signedInUser(request))) {
    const login = new URL("/login", request.url);
    login.searchParams.set("callbackUrl", pathname + search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

/** Broad because STAFF_PATH is only known at runtime. Static files are skipped. */
export const config = { matcher: ["/((?!_next/|icon.svg).*)"] };
