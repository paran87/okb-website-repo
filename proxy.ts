import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth/config";
import {
  SIGN_IN_PATH,
  SITE_ACCESS_API,
  SITE_ACCESS_COOKIE,
  basicAuthMatches,
  safeNextPath,
  siteAccessConfig,
  verifySiteToken,
} from "@/lib/auth/site-access";

const { auth } = NextAuth(authConfig);

/**
 * Site-wide sign-in while the website is not yet public (`lib/auth/site-access.ts`): a visitor without the
 * sign-in cookie is sent to the OKB sign-in page (/sign-in), and API routes answer 401. The user name and
 * password are SITE_ACCESS_USER / SITE_ACCESS_PASSWORD (Vercel variables, never in the code); with either
 * unset the check is off (local development, or to open the site again).
 *
 * Not covered: the Vercel cron job (/api/cron/*, which checks CRON_SECRET itself), the health probe
 * (/api/health), Next.js assets and the static files skipped by the matcher below (the sign-in page needs
 * its fonts, photo and logos before signing in).
 */
const NO_INDEX = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export default auth(async (request) => {
  const access = siteAccessConfig();
  if (!access) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  const signedIn =
    (await verifySiteToken(request.cookies.get(SITE_ACCESS_COOKIE)?.value, access)) ||
    basicAuthMatches(request.headers.get("authorization"), access);

  if (pathname === SITE_ACCESS_API) return NextResponse.next();
  // The admin session check every page makes (answers "no session"), so the sign-in page loads without errors.
  if (pathname === "/api/auth/session" && request.method === "GET" && !signedIn) return NextResponse.next();
  if (pathname === SIGN_IN_PATH) {
    if (!signedIn) return NextResponse.next({ headers: NO_INDEX });
    // Already signed in: go where the sign-in page would have sent them.
    return NextResponse.redirect(new URL(safeNextPath(request.nextUrl.searchParams.get("next")), request.url));
  }
  if (signedIn) return NextResponse.next();

  if (pathname.startsWith("/api/") || request.method !== "GET") {
    return NextResponse.json(
      { success: false, error: { code: "UNAUTHORIZED", message: "Sign in to use the OKB website." } },
      { status: 401, headers: NO_INDEX },
    );
  }
  const url = new URL(SIGN_IN_PATH, request.url);
  const next = safeNextPath(`${pathname}${search}`);
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url, { headers: NO_INDEX });
});

export const config = {
  matcher: [
    // Pages and API routes; skip the cron job and health probe, Next internals and static assets.
    "/((?!api/cron|api/health|studies|waterway-tiles|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
