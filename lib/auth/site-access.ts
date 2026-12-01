/**
 * Site-wide sign-in while the website is not public. The user name and password are the Vercel variables
 * SITE_ACCESS_USER / SITE_ACCESS_PASSWORD (never in the code); with either unset the check is off.
 *
 * Signing in on /sign-in sets an HttpOnly cookie `<expiry>.<signature>`: an HMAC-SHA256 of the expiry,
 * keyed with the user name and password, so changing the password signs everyone out. Web Crypto only, so
 * the same code runs in the proxy and in route handlers.
 */

export const SITE_ACCESS_COOKIE = "okb_site_access";
export const SITE_ACCESS_DAYS = 30;
export const SIGN_IN_PATH = "/sign-in";
export const SITE_ACCESS_API = "/api/site-access";

export interface SiteAccess {
  user: string;
  password: string;
}

export function siteAccessConfig(): SiteAccess | null {
  const user = process.env.SITE_ACCESS_USER?.trim();
  const password = process.env.SITE_ACCESS_PASSWORD;
  return user && password ? { user, password } : null;
}

/** Compares in time that does not depend on where the strings differ. */
export function sameText(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export function credentialsMatch(user: string, password: string, access: SiteAccess): boolean {
  // Both compared, so a wrong user name takes as long as a wrong password. User names ignore case.
  const userOk = sameText(user.trim().toLowerCase(), access.user.toLowerCase());
  const passwordOk = sameText(password, access.password);
  return userOk && passwordOk;
}

function base64Url(bytes: ArrayBuffer): string {
  let text = "";
  for (const byte of new Uint8Array(bytes)) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sign(expiry: number, access: SiteAccess): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(`okb-site-access\n${access.user}\n${access.password}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return base64Url(await crypto.subtle.sign("HMAC", key, encoder.encode(`okb-site:${expiry}`)));
}

export async function createSiteToken(access: SiteAccess): Promise<{ token: string; maxAge: number }> {
  const maxAge = SITE_ACCESS_DAYS * 24 * 60 * 60;
  const expiry = Math.floor(Date.now() / 1000) + maxAge;
  return { token: `${expiry}.${await sign(expiry, access)}`, maxAge };
}

export async function verifySiteToken(token: string | undefined, access: SiteAccess): Promise<boolean> {
  if (!token) return false;
  const dot = token.indexOf(".");
  const expiry = Number(token.slice(0, dot));
  if (dot < 1 || !Number.isInteger(expiry) || expiry < Date.now() / 1000) return false;
  return sameText(token.slice(dot + 1), await sign(expiry, access));
}

/** HTTP Basic credentials still work for scripts and tools (the browser is never asked for them any more). */
export function basicAuthMatches(header: string | null, access: SiteAccess): boolean {
  const [scheme, encoded] = (header ?? "").split(" ");
  if (scheme?.toLowerCase() !== "basic" || !encoded) return false;
  let decoded: string;
  try {
    decoded = new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));
  } catch {
    return false;
  }
  const colon = decoded.indexOf(":");
  return colon >= 0 && credentialsMatch(decoded.slice(0, colon), decoded.slice(colon + 1), access);
}

/** Where to go after signing in: a path on this site only (never `//host` or another origin), never /sign-in itself. */
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (next === SIGN_IN_PATH || next.startsWith(`${SIGN_IN_PATH}?`) || next.startsWith("/api/")) return "/";
  return next;
}
