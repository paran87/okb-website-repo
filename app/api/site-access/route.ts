import { NextResponse, type NextRequest } from "next/server";
import { clientIp } from "@/features/flood-report/server/rate-limit";
import {
  SIGN_IN_PATH,
  SITE_ACCESS_COOKIE,
  createSiteToken,
  credentialsMatch,
  safeNextPath,
  siteAccessConfig,
} from "@/lib/auth/site-access";

export const dynamic = "force-dynamic";

/**
 * Sign in to the website (the /sign-in page). Takes JSON `{ user, password, next }` from the page's script,
 * or a plain form post (works without JavaScript: answered with a redirect). DELETE signs out.
 * Ten tries per address per 10 minutes, and a wrong password waits a moment before answering.
 */
const LIMIT = 10;
const WINDOW_MS = 10 * 60_000;
const attempts = new Map<string, number[]>();

function tooManyTries(request: NextRequest): boolean {
  const key = clientIp(request);
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  attempts.set(key, recent);
  if (attempts.size > 5000) for (const [k, v] of attempts) if (!v.some((t) => now - t < WINDOW_MS)) attempts.delete(k);
  return recent.length > LIMIT;
}

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: NextRequest) {
  const isJson = request.headers.get("content-type")?.includes("application/json") ?? false;
  let user = "";
  let password = "";
  let next: unknown = "/";
  try {
    if (isJson) {
      const body = (await request.json()) as Record<string, unknown>;
      user = typeof body.user === "string" ? body.user : "";
      password = typeof body.password === "string" ? body.password : "";
      next = body.next;
    } else {
      const form = await request.formData();
      user = String(form.get("user") ?? "");
      password = String(form.get("password") ?? "");
      next = form.get("next");
    }
  } catch {
    // An unreadable body is treated as a wrong sign-in below.
  }
  const target = safeNextPath(next);

  const failed = (code: "wrong" | "limit", status: number, message: string) => {
    if (isJson) return NextResponse.json({ ok: false, code, message }, { status, headers: NO_STORE });
    const url = new URL(SIGN_IN_PATH, request.url);
    url.searchParams.set("error", code);
    if (target !== "/") url.searchParams.set("next", target);
    return NextResponse.redirect(url, 303);
  };

  if (tooManyTries(request)) {
    return failed("limit", 429, "Too many sign-in attempts. Please wait a few minutes and try again.");
  }

  const access = siteAccessConfig();
  if (access && !credentialsMatch(user, password, access)) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    return failed("wrong", 401, "The user name or password is not correct.");
  }

  const response = isJson
    ? NextResponse.json({ ok: true, next: target }, { headers: NO_STORE })
    : NextResponse.redirect(new URL(target, request.url), 303);
  if (access) {
    const { token, maxAge } = await createSiteToken(access);
    response.cookies.set(SITE_ACCESS_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge,
    });
  }
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true }, { headers: NO_STORE });
  response.cookies.delete(SITE_ACCESS_COOKIE);
  return response;
}
