"use client";

import React from "react";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FilePenLine,
  GraduationCap,
  Mail,
  UserCog,
  Users,
} from "lucide-react";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { LOCALES, type Locale } from "@/i18n/request";

interface LandingClientProps {
  locale: Locale;
}

export function LandingClient({ locale }: LandingClientProps) {
  const t = useTranslations("landing");
  const tLang = useTranslations("language");

  const router = useRouter();
  const pathname = usePathname();

  const handleLocaleSwitch = (targetLocale: Locale) => {
    if (targetLocale === locale) return;
    router.replace(pathname || "/", { locale: targetLocale });
  };

  return (
    <div className="bg-surface text-on-surface font-body min-h-screen antialiased flex flex-col">
      {/* Top Site Navigation */}
      <header className="bg-surface-container-lowest border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg h-16 flex items-center justify-between gap-gutter-md">
          <a href="#top" className="flex items-center gap-gutter-sm shrink-0">
            <span className="w-9 h-9 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" aria-hidden={true} />
            </span>
            <span className="font-headline text-title-lg text-on-surface">
              Ultranote
            </span>
          </a>

          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-gutter-lg"
          >
            <a
              href="#portals"
              className="font-label text-label-lg text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              {t("navPortals")}
            </a>
            <a
              href="#standards"
              className="font-label text-label-lg text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              {t("navStandards")}
            </a>
            <a
              href="#demo"
              className="font-label text-label-lg text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
            >
              {t("navContact")}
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
              href="/demo"
              className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change"
            >
              <span className="font-label text-label-lg">{t("demoBtn")}</span>
            </Link>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
          <div className="lg:col-span-7 flex flex-col items-start gap-gutter-lg">
            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-surface-container-low border border-outline-variant text-primary-container">
              <BadgeCheck className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span className="font-label text-label-sm">
                {t("heroEyebrow")}
              </span>
            </span>

            <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance">
              {t("heroTitle")}
            </h1>

            <p className="font-body text-body-lg text-on-surface-variant max-w-prose text-pretty">
              {t("heroSub")}
            </p>

            <div className="flex flex-wrap items-center gap-gutter-md">
              <Link
                href="/demo"
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change"
              >
                <span className="font-label text-label-lg">
                  {t("heroPrimaryCta")}
                </span>
                <ArrowRight
                  className="w-4 h-4 shrink-0 rtl:rotate-180"
                  aria-hidden={true}
                />
              </Link>
            </div>
          </div>

          {/* Visible Role Preview Cards (Élève, Prof, Direction) */}
          <div className="lg:col-span-5 flex flex-col">
            <div className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm px-gutter-xs pb-gutter-xs border-b border-outline-variant">
                <div className="flex items-center gap-gutter-xs">
                  <Building2
                    className="w-4 h-4 text-primary-container shrink-0"
                    aria-hidden={true}
                  />
                  <span className="font-title text-title-md text-on-surface">
                    {t("prevSchoolTitle")}
                  </span>
                </div>
                <span className="px-gutter-sm py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant text-on-surface-variant font-label text-label-sm tabular-nums">
                  {t("prevYear")}
                </span>
              </div>

              {/* Élève & Parent */}
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
                <header className="flex items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm">
                    <span className="w-8 h-8 rounded bg-surface-container-low text-primary-container flex items-center justify-center shrink-0">
                      <GraduationCap className="w-4 h-4" aria-hidden={true} />
                    </span>
                    <div className="flex flex-col">
                      <span className="font-title text-title-md text-on-surface">
                        {t("prevStudentTitle")}
                      </span>
                      <span className="font-label text-label-sm text-on-surface-variant">
                        {t("prevStudentClass")}
                      </span>
                    </div>
                  </div>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-mono text-label-sm tabular-nums">
                    16.45 / 20
                  </span>
                </header>
                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-variant">
                  <span className="font-body text-body-md text-on-surface-variant">
                    {t("prevStudentSub")}
                  </span>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                    {t("prevStudentBadge")}
                  </span>
                </div>
              </article>

              {/* Enseignant (Prof) */}
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
                <header className="flex items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm">
                    <span className="w-8 h-8 rounded bg-surface-container-low text-primary-container flex items-center justify-center shrink-0">
                      <FilePenLine className="w-4 h-4" aria-hidden={true} />
                    </span>
                    <div className="flex flex-col">
                      <span className="font-title text-title-md text-on-surface">
                        {t("prevTeacherTitle")}
                      </span>
                      <span className="font-label text-label-sm text-on-surface-variant">
                        {t("prevTeacherClass")}
                      </span>
                    </div>
                  </div>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-surface-container-low text-primary-container font-label text-label-sm tabular-nums">
                    {t("prevTeacherAvg")}
                  </span>
                </header>
                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-variant">
                  <span className="font-body text-body-md text-on-surface-variant">
                    {t("prevTeacherSub")}
                  </span>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                    {t("prevTeacherBadge")}
                  </span>
                </div>
              </article>

              {/* Direction */}
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
                <header className="flex items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm">
                    <span className="w-8 h-8 rounded bg-surface-container-low text-primary-container flex items-center justify-center shrink-0">
                      <UserCog className="w-4 h-4" aria-hidden={true} />
                    </span>
                    <div className="flex flex-col">
                      <span className="font-title text-title-md text-on-surface">
                        {t("prevAdminTitle")}
                      </span>
                      <span className="font-label text-label-sm text-on-surface-variant">
                        {t("prevAdminClass")}
                      </span>
                    </div>
                  </div>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm tabular-nums">
                    {t("prevAdminRate")}
                  </span>
                </header>
                <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs border-t border-outline-variant">
                  <span className="font-body text-body-md text-on-surface-variant">
                    {t("prevAdminSub")}
                  </span>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                    {t("prevAdminBadge")}
                  </span>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* 3 Role-Based Portals */}
        <section
          id="portals"
          className="bg-surface-container-lowest border-y border-outline-variant py-section"
        >
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-col gap-gutter-lg">
            <header className="flex flex-col gap-gutter-xs max-w-2xl">
              <h2 className="font-headline text-headline-lg text-on-surface">
                {t("portalsHeading")}
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                {t("portalsSub")}
              </p>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
              <article className="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md h-full">
                <div className="flex flex-col gap-gutter-md">
                  <header className="flex items-center justify-between gap-gutter-sm">
                    <h3 className="font-title text-title-lg text-on-surface">
                      {t("p1Title")}
                    </h3>
                    <GraduationCap
                      className="w-5 h-5 text-primary-container shrink-0"
                      aria-hidden={true}
                    />
                  </header>
                  <p className="font-body text-body-md text-on-surface-variant text-pretty">
                    {t("p1Desc")}
                  </p>
                </div>
                <ul className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-outline-variant">
                  <li className="flex items-center gap-gutter-xs font-body text-body-md text-on-surface">
                    <CheckCircle2
                      className="w-4 h-4 text-success shrink-0"
                      aria-hidden={true}
                    />
                    <span>{t("p1b1")}</span>
                  </li>
                  <li className="flex items-center gap-gutter-xs font-body text-body-md text-on-surface">
                    <CheckCircle2
                      className="w-4 h-4 text-success shrink-0"
                      aria-hidden={true}
                    />
                    <span>{t("p1b2")}</span>
                  </li>
                  <li className="flex items-center gap-gutter-xs font-body text-body-md text-on-surface">
                    <CheckCircle2
                      className="w-4 h-4 text-success shrink-0"
                      aria-hidden={true}
                    />
                    <span>{t("p1b3")}</span>
                  </li>
                </ul>
              </article>

              <article className="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md h-full">
                <div className="flex flex-col gap-gutter-md">
                  <header className="flex items-center justify-between gap-gutter-sm">
                    <h3 className="font-title text-title-lg text-on-surface">
                      {t("p2Title")}
                    </h3>
                    <FilePenLine
                      className="w-5 h-5 text-primary-container shrink-0"
                      aria-hidden={true}
                    />
                  </header>
                  <p className="font-body text-body-md text-on-surface-variant text-pretty">
                    {t("p2Desc")}
                  </p>
                </div>
                <ul className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-outline-variant">
                  <li className="flex items-center gap-gutter-xs font-body text-body-md text-on-surface">
                    <CheckCircle2
                      className="w-4 h-4 text-success shrink-0"
                      aria-hidden={true}
                    />
                    <span>{t("p2b1")}</span>
                  </li>
                  <li className="flex items-center gap-gutter-xs font-body text-body-md text-on-surface">
                    <CheckCircle2
                      className="w-4 h-4 text-success shrink-0"
                      aria-hidden={true}
                    />
                    <span>{t("p2b2")}</span>
                  </li>
                  <li className="flex items-center gap-gutter-xs font-body text-body-md text-on-surface">
                    <CheckCircle2
                      className="w-4 h-4 text-success shrink-0"
                      aria-hidden={true}
                    />
                    <span>{t("p2b3")}</span>
                  </li>
                </ul>
              </article>

              <article className="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md h-full">
                <div className="flex flex-col gap-gutter-md">
                  <header className="flex items-center justify-between gap-gutter-sm">
                    <h3 className="font-title text-title-lg text-on-surface">
                      {t("p3Title")}
                    </h3>
                    <UserCog
                      className="w-5 h-5 text-primary-container shrink-0"
                      aria-hidden={true}
                    />
                  </header>
                  <p className="font-body text-body-md text-on-surface-variant text-pretty">
                    {t("p3Desc")}
                  </p>
                </div>
                <ul className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-outline-variant">
                  <li className="flex items-center gap-gutter-xs font-body text-body-md text-on-surface">
                    <CheckCircle2
                      className="w-4 h-4 text-success shrink-0"
                      aria-hidden={true}
                    />
                    <span>{t("p3b1")}</span>
                  </li>
                  <li className="flex items-center gap-gutter-xs font-body text-body-md text-on-surface">
                    <CheckCircle2
                      className="w-4 h-4 text-success shrink-0"
                      aria-hidden={true}
                    />
                    <span>{t("p3b2")}</span>
                  </li>
                  <li className="flex items-center gap-gutter-xs font-body text-body-md text-on-surface">
                    <CheckCircle2
                      className="w-4 h-4 text-success shrink-0"
                      aria-hidden={true}
                    />
                    <span>{t("p3b3")}</span>
                  </li>
                </ul>
              </article>
            </div>
          </div>
        </section>

        {/* Practical Features Section */}
        <section
          id="standards"
          className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg py-section flex flex-col gap-gutter-lg"
        >
          <header className="flex flex-col gap-gutter-xs max-w-2xl">
            <h2 className="font-headline text-headline-lg text-on-surface">
              {t("stdHeading")}
            </h2>
          </header>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <Users
                className="w-6 h-6 text-primary-container shrink-0"
                aria-hidden={true}
              />
              <h3 className="font-title text-title-md text-on-surface">
                {t("std1Title")}
              </h3>
              <p className="font-body text-body-md text-on-surface-variant">
                {t("std1Desc")}
              </p>
            </div>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <ClipboardCheck
                className="w-6 h-6 text-primary-container shrink-0"
                aria-hidden={true}
              />
              <h3 className="font-title text-title-md text-on-surface">
                {t("std2Title")}
              </h3>
              <p className="font-body text-body-md text-on-surface-variant">
                {t("std2Desc")}
              </p>
            </div>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <Mail
                className="w-6 h-6 text-primary-container shrink-0"
                aria-hidden={true}
              />
              <h3 className="font-title text-title-md text-on-surface">
                {t("std3Title")}
              </h3>
              <p className="font-body text-body-md text-on-surface-variant">
                {t("std3Desc")}
              </p>
            </div>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
              <BookOpen
                className="w-6 h-6 text-primary-container shrink-0"
                aria-hidden={true}
              />
              <h3 className="font-title text-title-md text-on-surface">
                {t("std4Title")}
              </h3>
              <p className="font-body text-body-md text-on-surface-variant">
                {t("std4Desc")}
              </p>
            </div>
          </div>
        </section>

        {/* Demo CTA Section */}
        <section
          id="demo"
          className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg pb-section"
        >
          <div className="bg-primary-container text-on-primary-container rounded-md p-gutter-lg lg:p-gutter-xl flex flex-wrap items-center justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs max-w-xl">
              <h2 className="font-headline text-headline-lg text-on-primary-container">
                {t("ctaTitle")}
              </h2>
              <p className="font-body text-body-md text-on-primary-container opacity-90">
                {t("ctaSub")}
              </p>
            </div>
            <a
              href="mailto:nouibetdhia@gmail.com?subject=Ultranote%20%E2%80%94%20Demande%20de%20pr%C3%A9sentation"
              className="px-gutter-lg py-gutter-sm rounded bg-surface-container-lowest text-primary-container hover:bg-surface-container-low transition-colors duration-state-change font-label text-label-lg"
            >
              {t("ctaBtn")}
            </a>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-surface-container-lowest border-t border-outline-variant py-gutter-lg">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span className="font-title text-title-md text-on-surface">
              Ultranote
            </span>
            <span className="font-body text-body-md text-on-surface-variant">
              {t("footerTag")}
            </span>
          </div>
          <a
            href="mailto:nouibetdhia@gmail.com"
            className="font-mono text-label-sm text-on-surface-variant hover:text-on-surface transition-colors duration-state-change"
          >
            nouibetdhia@gmail.com
          </a>
        </div>
      </footer>
    </div>
  );
}
