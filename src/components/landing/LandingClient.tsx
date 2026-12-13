"use client";

import React from "react";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
  Languages,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from "lucide-react";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { LOCALES, type Locale } from "@/i18n/request";

interface LandingClientProps {
  locale: Locale;
}

export function LandingClient({ locale }: LandingClientProps) {
  const t = useTranslations("landing");
  const tApp = useTranslations("app");
  const tAuth = useTranslations("auth");
  const tLang = useTranslations("language");

  const router = useRouter();
  const pathname = usePathname();

  const handleLocaleSwitch = (targetLocale: Locale) => {
    if (targetLocale === locale) return;
    router.replace(pathname || "/", { locale: targetLocale });
  };

  const portals = [
    {
      key: "student",
      Icon: GraduationCap,
      accent: "bg-primary-container text-on-primary-container",
      title: t("portals.studentTitle"),
      desc: t("portals.studentDesc"),
      tag: t("portals.studentTag"),
    },
    {
      key: "parent",
      Icon: Users,
      accent: "bg-success text-on-success",
      title: t("portals.parentTitle"),
      desc: t("portals.parentDesc"),
      tag: t("portals.parentTag"),
    },
    {
      key: "teacher",
      Icon: BookOpen,
      accent: "bg-secondary text-on-secondary",
      title: t("portals.teacherTitle"),
      desc: t("portals.teacherDesc"),
      tag: t("portals.teacherTag"),
    },
    {
      key: "admin",
      Icon: Building2,
      accent: "bg-tertiary-container text-on-tertiary-container",
      title: t("portals.adminTitle"),
      desc: t("portals.adminDesc"),
      tag: t("portals.adminTag"),
    },
  ];

  const features = [
    {
      key: "calendar",
      Icon: CalendarDays,
      title: t("features.calendarTitle"),
      desc: t("features.calendarDesc"),
    },
    {
      key: "rtl",
      Icon: Languages,
      title: t("features.rtlTitle"),
      desc: t("features.rtlDesc"),
    },
    {
      key: "sovereignty",
      Icon: ShieldCheck,
      title: t("features.sovereigntyTitle"),
      desc: t("features.sovereigntyDesc"),
    },
    {
      key: "integrity",
      Icon: Lock,
      title: t("features.integrityTitle"),
      desc: t("features.integrityDesc"),
    },
    {
      key: "messaging",
      Icon: Mail,
      title: t("features.messagingTitle"),
      desc: t("features.messagingDesc"),
    },
    {
      key: "mobile",
      Icon: Smartphone,
      title: t("features.mobileTitle"),
      desc: t("features.mobileDesc"),
    },
  ];

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-surface-container-lowest/95 backdrop-blur border-b border-outline-variant">
        <div className="max-w-6xl mx-auto px-gutter-md lg:px-gutter-lg h-16 flex items-center justify-between gap-gutter-md">
          <Link href="/" className="flex items-center gap-gutter-sm shrink-0">
            <div className="w-9 h-9 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" aria-hidden={true} />
            </div>
            <div className="flex flex-col">
              <span className="font-headline text-title-lg text-on-surface">
                {tApp("name")}
              </span>
              <span className="font-label text-label-sm text-on-surface-variant hidden sm:inline">
                {t("nav.tagline")}
              </span>
            </div>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-gutter-lg font-label text-label-lg text-on-surface-variant"
          >
            <a
              href="#portals"
              className="hover:text-on-surface transition-colors duration-state-change"
            >
              {t("nav.portals")}
            </a>
            <a
              href="#features"
              className="hover:text-on-surface transition-colors duration-state-change"
            >
              {t("nav.features")}
            </a>
            <a
              href="#sovereignty"
              className="hover:text-on-surface transition-colors duration-state-change"
            >
              {t("nav.sovereignty")}
            </a>
          </nav>

          <div className="flex items-center gap-gutter-sm">
            {/* Language Switcher */}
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
                    className={`px-gutter-sm py-gutter-xs rounded transition-colors duration-state-change font-label text-label-sm uppercase ${
                      active
                        ? "bg-primary-container text-on-primary-container"
                        : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest"
                    }`}
                  >
                    {tLang(loc)}
                  </button>
                );
              })}
            </div>

            <Link
              href="/login"
              className="hidden sm:inline-flex items-center px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low transition-colors duration-state-change font-label text-label-lg"
            >
              {t("nav.signIn")}
            </Link>

            <Link
              href="/demo"
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change font-label text-label-lg"
            >
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span>{t("nav.tryDemo")}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-gutter-md lg:px-gutter-lg pt-section pb-section">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
              <div className="inline-flex items-center gap-gutter-xs self-start px-gutter-md py-gutter-xs rounded-full bg-surface-container-low border border-outline-variant text-primary-container">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span className="font-label text-label-sm">
                  {t("hero.badge")}
                </span>
              </div>

              <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface">
                {t("hero.title")}
              </h1>

              <p className="font-body text-body-lg text-on-surface-variant max-w-2xl">
                {t("hero.subtitle")}
              </p>

              <div className="flex flex-wrap items-center gap-gutter-sm">
                <Link
                  href="/demo"
                  className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change font-label text-title-md"
                >
                  <Sparkles className="w-4 h-4 shrink-0" aria-hidden={true} />
                  <span>{t("hero.ctaDemo")}</span>
                  <ArrowRight
                    className="w-4 h-4 shrink-0 rtl:rotate-180"
                    aria-hidden={true}
                  />
                </Link>

                <Link
                  href="/login"
                  className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low transition-colors duration-state-change font-label text-title-md"
                >
                  <span>{t("hero.ctaLogin")}</span>
                </Link>
              </div>

              {/* Trust Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md pt-gutter-md border-t border-outline-variant">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-title-lg text-primary tabular-nums">
                    4
                  </span>
                  <span className="font-label text-label-sm text-on-surface-variant">
                    {t("stats.portals")}
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-title-lg text-primary">
                    FR · AR · EN
                  </span>
                  <span className="font-label text-label-sm text-on-surface-variant">
                    {t("stats.languages")}
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-title-lg text-primary">
                    T1 → T3
                  </span>
                  <span className="font-label text-label-sm text-on-surface-variant">
                    {t("stats.trimesters")}
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-mono text-title-lg text-success">
                    18-07
                  </span>
                  <span className="font-label text-label-sm text-on-surface-variant">
                    {t("stats.sovereign")}
                  </span>
                </div>
              </div>
            </div>

            {/* Live Academic Preview Card */}
            <div className="lg:col-span-5">
              <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-outline-variant">
                  <div className="flex items-center gap-gutter-sm">
                    <div className="w-8 h-8 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                      <GraduationCap className="w-4 h-4" aria-hidden={true} />
                    </div>
                    <div className="flex flex-col">
                      <span className="font-title text-title-md text-on-surface">
                        Lycée El Mokrani
                      </span>
                      <span className="font-mono text-label-sm text-on-surface-variant">
                        3AS-SE1 · 2026–2027
                      </span>
                    </div>
                  </div>
                  <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                    {t("preview.termOpen")}
                  </span>
                </div>

                {/* Average Highlight */}
                <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      {t("preview.generalAverage")}
                    </span>
                    <span className="font-mono text-headline-lg text-primary tabular-nums">
                      16.45 / 20
                    </span>
                  </div>
                  <span className="px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                    {t("preview.excellent")}
                  </span>
                </div>

                {/* Sample Subjects */}
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between p-gutter-sm rounded bg-surface border border-outline-variant/70">
                    <div className="flex flex-col">
                      <span className="font-title text-title-md text-on-surface">
                        {t("preview.math")}
                      </span>
                      <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                        {t("preview.coeff")} 5
                      </span>
                    </div>
                    <span className="font-mono text-title-md text-success tabular-nums">
                      17.25 / 20
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-gutter-sm rounded bg-surface border border-outline-variant/70">
                    <div className="flex flex-col">
                      <span className="font-title text-title-md text-on-surface">
                        {t("preview.physics")}
                      </span>
                      <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                        {t("preview.coeff")} 4
                      </span>
                    </div>
                    <span className="font-mono text-title-md text-success tabular-nums">
                      15.80 / 20
                    </span>
                  </div>
                </div>

                {/* Schedule + Status pills */}
                <div className="flex flex-wrap items-center justify-between gap-gutter-xs pt-gutter-sm border-t border-outline-variant">
                  <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-on-surface-variant">
                    <CalendarDays className="w-4 h-4 shrink-0 text-primary-container" aria-hidden={true} />
                    {t("preview.weekDays")}
                  </span>
                  <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-success">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden={true} />
                    {t("preview.liveDemo")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4 Portals Section */}
        <section
          id="portals"
          className="bg-surface-container-lowest border-y border-outline-variant py-section"
        >
          <div className="max-w-6xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-col gap-gutter-xl">
            <div className="flex flex-col gap-gutter-xs max-w-2xl">
              <span className="font-label text-label-sm text-primary-container uppercase">
                {t("portals.eyebrow")}
              </span>
              <h2 className="font-headline text-headline-lg text-on-surface">
                {t("portals.title")}
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                {t("portals.subtitle")}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              {portals.map((p) => {
                const Icon = p.Icon;
                return (
                  <div
                    key={p.key}
                    className="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-gutter-sm">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <div
                          className={`w-10 h-10 rounded flex items-center justify-center shrink-0 ${p.accent}`}
                        >
                          <Icon className="w-5 h-5" aria-hidden={true} />
                        </div>
                        <span className="px-gutter-sm py-gutter-xs rounded-full bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-on-surface-variant">
                          {p.tag}
                        </span>
                      </div>
                      <h3 className="font-headline text-title-lg text-on-surface">
                        {p.title}
                      </h3>
                      <p className="font-body text-body-md text-on-surface-variant">
                        {p.desc}
                      </p>
                    </div>

                    <Link
                      href="/demo"
                      className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-primary-container hover:text-primary transition-colors duration-state-change"
                    >
                      <span>{t("portals.tryPortal")}</span>
                      <ArrowRight
                        className="w-4 h-4 shrink-0 rtl:rotate-180"
                        aria-hidden={true}
                      />
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6 Pillars / Features Section */}
        <section
          id="features"
          className="max-w-6xl mx-auto px-gutter-md lg:px-gutter-lg py-section flex flex-col gap-gutter-xl"
        >
          <div className="flex flex-col gap-gutter-xs max-w-2xl">
            <span className="font-label text-label-sm text-primary-container uppercase">
              {t("features.eyebrow")}
            </span>
            <h2 className="font-headline text-headline-lg text-on-surface">
              {t("features.title")}
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              {t("features.subtitle")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
            {features.map((f) => {
              const Icon = f.Icon;
              return (
                <div
                  key={f.key}
                  className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm"
                >
                  <div className="w-10 h-10 rounded bg-surface-container-low text-primary-container flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden={true} />
                  </div>
                  <h3 className="font-headline text-title-lg text-on-surface">
                    {f.title}
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant">
                    {f.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Final Sovereignty & Pilot CTA */}
        <section
          id="sovereignty"
          className="max-w-6xl mx-auto px-gutter-md lg:px-gutter-lg pb-section"
        >
          <div className="rounded-lg bg-primary text-on-primary p-gutter-lg lg:p-gutter-xl flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-sm max-w-2xl">
              <div className="inline-flex items-center gap-gutter-xs text-inverse-primary">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span className="font-label text-label-sm uppercase">
                  {t("cta.badge")}
                </span>
              </div>
              <h2 className="font-headline text-headline-lg text-on-primary">
                {t("cta.title")}
              </h2>
              <p className="font-body text-body-lg text-inverse-on-surface">
                {t("cta.subtitle")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
              <Link
                href="/demo"
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-surface-container-lowest text-primary hover:bg-surface-container-low transition-colors duration-state-change font-label text-title-md"
              >
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden={true} />
                <span>{t("cta.demoButton")}</span>
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-md rounded border border-inverse-primary text-on-primary hover:bg-primary-container transition-colors duration-state-change font-label text-title-md"
              >
                <span>{t("cta.loginButton")}</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-surface-container-lowest border-t border-outline-variant py-gutter-lg">
        <div className="max-w-6xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-gutter-sm text-on-surface-variant">
          <div className="flex items-center gap-gutter-xs">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden={true} />
            <span className="font-label text-label-sm">
              {tAuth("sovereignNotice")}
            </span>
          </div>
          <span className="font-mono text-label-sm">
            © 2026 {tApp("name")}
          </span>
        </div>
      </footer>
    </div>
  );
}
