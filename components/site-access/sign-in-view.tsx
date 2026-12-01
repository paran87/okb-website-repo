"use client";

import { useRef, useState, type FormEvent } from "react";
import { motion, useAnimationControls, useReducedMotion, type Variants } from "framer-motion";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, ShieldCheck, User } from "lucide-react";
import { OkbLogo } from "@/components/brand/okb-logo";
import { SITE_ACCESS_API } from "@/lib/auth/site-access";

const BANNER = "/photos/aerial-river-dredging.webp";

const container: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } },
};
const item: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
};

/**
 * Sign-in page in the home hero's poster style: the aerial dredging photo under a navy veil, the program
 * title, and a glass card with the form. The form posts to /api/site-access (also without JavaScript); with
 * JavaScript it signs in without leaving the page and then opens where the visitor was going.
 */
export function SignInView({ next, initialError }: { next: string; initialError: string | null }) {
  const reduce = useReducedMotion();
  const [error, setError] = useState(initialError);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const shake = useAnimationControls();
  const passwordRef = useRef<HTMLInputElement>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const response = await fetch(SITE_ACCESS_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user: form.get("user"), password: form.get("password"), next }),
      });
      const result = (await response.json().catch(() => null)) as { ok?: boolean; next?: string; message?: string } | null;
      if (response.ok && result?.ok) {
        // A full page load, so everything on the next page loads with the new sign-in.
        window.location.assign(result.next ?? next);
        return;
      }
      setError(result?.message ?? "Could not sign in. Please try again.");
    } catch {
      setError("No connection. Check your internet and try again.");
    }
    setPending(false);
    if (!reduce) void shake.start({ x: [0, -9, 8, -6, 4, 0], transition: { duration: 0.4 } });
    passwordRef.current?.select();
  }

  return (
    <main className="okb-public okb-signin">
      <div aria-hidden className="okb-home-hero__image okb-signin__image" style={{ backgroundImage: `url(${BANNER})` }} />
      <div aria-hidden className="okb-signin__veil" />
      <div aria-hidden className="okb-home-hero__grid okb-signin__grid" />
      <div aria-hidden className="okb-signin__glow" />

      <div className="okb-signin__inner">
        <motion.section className="okb-signin__intro" variants={container} initial={reduce ? false : "hidden"} animate="show">
          <motion.div className="okb-signin__logos" variants={item}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/dpwh-logo.png" alt="Department of Public Works and Highways" width={130} height={130} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/bagong-pilipinas-logo.png" alt="Bagong Pilipinas" width={960} height={894} />
            <OkbLogo size={44} priority />
          </motion.div>

          <motion.p className="okb-hero-chip okb-signin__chip" variants={item}>
            <span className="okb-hero-chip__dot" aria-hidden />
            Philippine flood-control program
          </motion.p>

          <motion.h1 className="okb-home-title okb-signin__title" variants={item}>
            Oplan <span className="okb-home-title__accent">Kontra Baha</span>
          </motion.h1>

          <motion.span className="okb-hero-rule" variants={item} aria-hidden />

          <motion.p className="okb-signin__lead" variants={item}>
            The program website and the <strong>OKB Command Center</strong> are open to the program team while they
            are being prepared. Sign in to continue.
          </motion.p>
        </motion.section>

        <motion.section
          className="okb-signin__card"
          aria-labelledby="okb-signin-heading"
          initial={reduce ? false : { opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="okb-signin__card-head">
            <span className="okb-signin__badge" aria-hidden>
              <ShieldCheck className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 id="okb-signin-heading" className="okb-signin__heading">
                Sign in
              </h2>
              <p className="okb-signin__sub">Use the user name and password given to you.</p>
            </div>
          </div>

          <motion.form
            action={SITE_ACCESS_API}
            method="post"
            onSubmit={onSubmit}
            className="okb-signin__form"
            animate={shake}
          >
            <input type="hidden" name="next" value={next} />

            <label className="okb-signin__field">
              <span className="okb-signin__label">User name</span>
              <span className="okb-signin__control">
                <User className="okb-signin__icon" aria-hidden />
                <input
                  name="user"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  autoFocus
                  className="okb-signin__input"
                  aria-invalid={error ? true : undefined}
                />
              </span>
            </label>

            <label className="okb-signin__field">
              <span className="okb-signin__label">Password</span>
              <span className="okb-signin__control">
                <Lock className="okb-signin__icon" aria-hidden />
                <input
                  ref={passwordRef}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  className="okb-signin__input okb-signin__input--password"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? "okb-signin-error" : undefined}
                />
                <button
                  type="button"
                  className="okb-signin__reveal"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff className="size-[1.1rem]" aria-hidden /> : <Eye className="size-[1.1rem]" aria-hidden />}
                </button>
              </span>
            </label>

            <p id="okb-signin-error" className="okb-signin__error" role="alert" aria-live="polite">
              {error}
            </p>

            <button type="submit" className="okb-home-btn okb-home-btn--solid okb-signin__submit" disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              {pending ? "Signing in…" : "Sign in"}
              {pending ? null : <ArrowRight className="size-4" aria-hidden />}
            </button>
          </motion.form>

          <p className="okb-signin__note">You stay signed in on this device for 30 days.</p>
        </motion.section>
      </div>

      <footer className="okb-signin__foot">
        Department of Public Works and Highways · Oplan Kontra Baha
      </footer>
    </main>
  );
}
