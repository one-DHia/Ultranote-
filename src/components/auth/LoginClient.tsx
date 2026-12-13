"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { GraduationCap, KeyRound, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { LOCALES, type Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";

interface LoginClientProps {
  locale: Locale;
  initialUser: SessionUser | null;
}

function getPortalRoute(role: SessionUser["role"]): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "TEACHER":
      return "/teacher";
    case "PARENT":
      return "/parent";
    case "STUDENT":
      return "/student";
  }
}

export function LoginClient({ locale, initialUser }: LoginClientProps) {
  const tAuth = useTranslations("auth");
  const tApp = useTranslations("app");
  const tLang = useTranslations("language");

  const router = useRouter();
  const pathname = usePathname();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [authenticatedUser, setAuthenticatedUser] = useState<SessionUser | null>(
    initialUser && initialUser.mustChangePassword ? initialUser : null
  );
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);

  const handleLocaleSwitch = (targetLocale: Locale) => {
    if (targetLocale === locale) return;
    router.replace(pathname || "/login", { locale: targetLocale });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          setErrorMsg(tAuth("invalidCredentials"));
        } else {
          setErrorMsg(data?.error?.message ?? tAuth("genericError"));
        }
        return;
      }

      const user = data.user as SessionUser;
      if (user.mustChangePassword) {
        setAuthenticatedUser(user);
        setCurrentPassword(password);
        return;
      }

      router.replace(getPortalRoute(user.role), { locale: user.locale });
    } catch {
      setErrorMsg(tAuth("genericError"));
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangeError(null);

    if (newPassword.length < 8) {
      setChangeError(tAuth("passwordMinLength"));
      return;
    }

    if (newPassword !== confirmPassword) {
      setChangeError(tAuth("passwordMismatch"));
      return;
    }

    setChangingPassword(true);
    try {
      const res = await fetch("/api/v1/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChangeError(data?.error?.message ?? tAuth("genericError"));
        return;
      }

      const updatedUser = data.user as SessionUser;
      router.replace(getPortalRoute(updatedUser.role), {
        locale: updatedUser.locale,
      });
    } catch {
      setChangeError(tAuth("genericError"));
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSkipPasswordChange = () => {
    if (!authenticatedUser) return;
    router.replace(getPortalRoute(authenticatedUser.role), {
      locale: authenticatedUser.locale,
    });
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col justify-between p-gutter-md lg:p-gutter-xl">
      {/* Top Bar with Brand & Language Switcher */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <div className="w-10 h-10 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" aria-hidden={true} />
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-title-lg text-on-surface">
              {tApp("name")}
            </span>
            <span className="font-label text-label-sm text-on-surface-variant">
              {tApp("tagline")}
            </span>
          </div>
        </div>

        <div
          role="group"
          aria-label={tLang("switcherLabel")}
          className="inline-flex items-center p-gutter-xs rounded bg-surface-container-low border border-outline-variant gap-gutter-xs"
        >
          {LOCALES.map((loc) => {
            const active = loc === locale;
            return (
              <button
                key={loc}
                type="button"
                onClick={() => handleLocaleSwitch(loc)}
                aria-pressed={active}
                className={`px-gutter-sm py-gutter-xs rounded transition-colors duration-state-change ${
                  active
                    ? "bg-primary-container text-on-primary-container"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest"
                }`}
              >
                <span className="font-label text-label-sm">{tLang(loc)}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Centered Auth Card */}
      <main className="w-full max-w-md mx-auto my-gutter-xl">
        {!authenticatedUser ? (
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <div className="inline-flex items-center gap-gutter-xs text-primary-container">
                <Lock className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span className="font-label text-label-sm uppercase">
                  {tApp("name")}
                </span>
              </div>
              <h1 className="font-headline text-headline-lg text-on-surface">
                {tAuth("loginTitle")}
              </h1>
              <p className="font-body text-body-md text-on-surface-variant">
                {tAuth("loginSubtitle")}
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-gutter-sm rounded bg-error-container text-on-error-container border border-outline-variant font-label text-label-lg"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleLogin} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {tAuth("identifierLabel")}
                </span>
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={tAuth("identifierPlaceholder")}
                  className="w-full rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface focus:outline-none focus:border-primary-container"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {tAuth("passwordLabel")}
                </span>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tAuth("passwordPlaceholder")}
                  className="w-full rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface focus:outline-none focus:border-primary-container"
                />
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 transition-colors duration-state-change font-label text-label-lg"
              >
                {loading ? tAuth("signingIn") : tAuth("signInButton")}
              </button>
            </form>

            {process.env.NEXT_PUBLIC_DEMO_MODE !== "false" && (
              <div className="pt-gutter-md border-t border-outline-variant flex flex-col gap-gutter-sm">
                <p className="font-label text-label-sm text-on-surface-variant text-center">
                  {tAuth("demoHint")}
                </p>
                <Link
                  href="/demo"
                  className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-surface-container-low text-primary-container border border-outline-variant hover:bg-surface-container transition-colors duration-state-change font-label text-label-lg"
                >
                  <Sparkles className="w-4 h-4 shrink-0" aria-hidden={true} />
                  <span>{tAuth("demoButton")}</span>
                </Link>
              </div>
            )}
          </section>
        ) : (
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <div className="inline-flex items-center gap-gutter-xs text-warning">
                <KeyRound className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span className="font-mono text-label-sm">
                  {authenticatedUser.identifier}
                </span>
              </div>
              <h1 className="font-headline text-headline-md text-on-surface">
                {tAuth("firstLoginTitle")}
              </h1>
              <p className="font-body text-body-md text-on-surface-variant">
                {tAuth("firstLoginSubtitle")}
              </p>
            </div>

            {changeError && (
              <div
                role="alert"
                className="p-gutter-sm rounded bg-error-container text-on-error-container border border-outline-variant font-label text-label-lg"
              >
                {changeError}
              </div>
            )}

            <form
              onSubmit={handleChangePassword}
              className="flex flex-col gap-gutter-md"
            >
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {tAuth("currentPasswordLabel")}
                </span>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface focus:outline-none focus:border-primary-container"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {tAuth("newPasswordLabel")}
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface focus:outline-none focus:border-primary-container"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-lg text-on-surface">
                  {tAuth("confirmPasswordLabel")}
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-md text-on-surface focus:outline-none focus:border-primary-container"
                />
              </label>

              <div className="flex flex-col gap-gutter-sm mt-gutter-xs">
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 transition-colors duration-state-change font-label text-label-lg"
                >
                  {tAuth("updatePasswordButton")}
                </button>
                <button
                  type="button"
                  onClick={handleSkipPasswordChange}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-surface-container-low text-on-surface border border-outline-variant hover:bg-surface-container transition-colors duration-state-change font-label text-label-lg"
                >
                  {tAuth("continueToPortal")}
                </button>
              </div>
            </form>
          </section>
        )}
      </main>

      {/* Sovereign Law 18-07 Footer */}
      <footer className="max-w-5xl w-full mx-auto flex items-center justify-center gap-gutter-xs text-on-surface-variant">
        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden={true} />
        <span className="font-label text-label-sm">{tAuth("sovereignNotice")}</span>
      </footer>
    </div>
  );
}
