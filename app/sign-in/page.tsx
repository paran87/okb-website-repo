import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInView } from "@/components/site-access/sign-in-view";
import { safeNextPath, siteAccessConfig } from "@/lib/auth/site-access";
import "@/styles/okb-sign-in.css";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to view the Oplan Kontra Baha website and OKB Command Center.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  wrong: "The user name or password is not correct.",
  limit: "Too many sign-in attempts. Please wait a few minutes and try again.",
};

/** The website's sign-in page (see proxy.ts); replaces the browser's own password box. */
export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : "/");
  if (!siteAccessConfig()) redirect(next);
  const error = typeof params.error === "string" ? (ERRORS[params.error] ?? null) : null;
  return <SignInView next={next} initialError={error} />;
}
