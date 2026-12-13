"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  ClipboardCheck,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import { LOCALES, type Locale } from "@/i18n/request";

type DemoPortalKey =
  | "STUDENT"
  | "PARENT"
  | "TEACHER"
  | "ADMIN_DIRECTION"
  | "ADMIN_VIE_SCOLAIRE";

interface DemoClientProps {
  locale: Locale;
}

const DEMO_CARDS: Array<{
  portal: DemoPortalKey;
  titleKey: string;
  descKey: string;
  badgeKey: string;
  name: string;
  identifier: string;
  Icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  accentClass: string;
}> = [
  {
    portal: "STUDENT",
    titleKey: "studentTitle",
    descKey: "studentDesc",
    badgeKey: "studentBadge",
    name: "Yasmine Mansouri",
    identifier: "yasmine.mansouri.stu@ultranote.com",
    Icon: GraduationCap,
    accentClass: "bg-primary-container text-on-primary-container",
  },
  {
    portal: "PARENT",
    titleKey: "parentTitle",
    descKey: "parentDesc",
    badgeKey: "parentBadge",
    name: "Fatima Mansouri",
    identifier: "fatima.mansouri.par@ultranote.com",
    Icon: Users,
    accentClass: "bg-success text-on-success",
  },
  {
    portal: "TEACHER",
    titleKey: "teacherTitle",
    descKey: "teacherDesc",
    badgeKey: "teacherBadge",
    name: "Karim Meziane",
    identifier: "karim.meziane.prof@ultranote.com",
    Icon: BookOpen,
    accentClass: "bg-secondary text-on-secondary",
  },
  {
    portal: "ADMIN_DIRECTION",
    titleKey: "adminDirectionTitle",
    descKey: "adminDirectionDesc",
    badgeKey: "adminDirectionBadge",
    name: "Rachid Saadi",
    identifier: "rachid.saadi.adm@ultranote.com",
    Icon: Building2,
    accentClass: "bg-tertiary-container text-on-tertiary-container",
  },
  {
    portal: "ADMIN_VIE_SCOLAIRE",
    titleKey: "adminVieScolaireTitle",
    descKey: "adminVieScolaireDesc",
    badgeKey: "adminVieScolaireBadge",
    name: "Nadia Khelifi",
    identifier: "nadia.khelifi.adm@ultranote.com",
    Icon: ClipboardCheck,
    accentClass: "bg-warning text-on-warning",
  },
];

export function DemoClient({ locale }: DemoClientProps) {
  const tDemo = useTranslations("demo");
  const tAuth = useTranslations("auth");
  const tApp = useTranslations("app");
  const tLang = useTranslations("language");

  const router = useRouter();
  const pathname = usePathname();

  const [loadingPortal, setLoadingPortal] = useState<DemoPortalKey | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLocaleSwitch = (targetLocale: Locale) => {
    if (targetLocale === locale) return;
    router.replace(pathname || "/demo", { locale: targetLocale });
  };

  const handleEnterDemo = async (portal: DemoPortalKey) => {
    setErrorMsg(null);
    setLoadingPortal(portal);
    try {
      const res = await fetch("/api/v1/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? tAuth("genericError"));
        setLoadingPortal(null);
        return;
      }
      router.replace(data.redirectTo || "/student", { locale });
    } catch {
      setErrorMsg(tAuth("genericError"));
      setLoadingPortal(null);
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col justify-between p-gutter-md lg:p-gutter-lg">
      {/* Header */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <div className="w-9 h-9 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" aria-hidden={true} />
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-title-lg text-on-surface">
              {tApp("name")}
            </span>
            <span className="font-label text-label-sm text-on-surface-variant">
              {tDemo("headerTag")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-gutter-sm">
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
        </div>
      </header>

      {/* Main Demo Selector */}
      <main className="max-w-5xl w-full mx-auto my-gutter-lg flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <div className="inline-flex items-center gap-gutter-xs text-primary-container">
              <Sparkles className="w-4 h-4 shrink-0" aria-hidden={true} />
              <span className="font-label text-label-sm uppercase">
                {tDemo("eyebrow")}
              </span>
            </div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              {tDemo("title")}
            </h1>
            <p className="font-body text-body-md text-on-surface-variant max-w-2xl">
              {tDemo("subtitle")}
            </p>
          </div>

          <Link
            href="/login"
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low transition-colors duration-state-change font-label text-label-lg self-start sm:self-auto"
          >
            <ArrowLeft className="w-4 h-4 shrink-0 rtl:rotate-180" aria-hidden={true} />
            <span>{tDemo("backToLogin")}</span>
          </Link>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="p-gutter-sm rounded bg-error-container text-on-error-container border border-outline-variant font-label text-label-lg"
          >
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
          {DEMO_CARDS.map((card) => {
            const Icon = card.Icon;
            const isLoading = loadingPortal === card.portal;
            return (
              <div
                key={card.portal}
                className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-primary-container transition-colors duration-state-change"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <div
                      className={`w-10 h-10 rounded flex items-center justify-center shrink-0 ${card.accentClass}`}
                    >
                      <Icon className="w-5 h-5" aria-hidden={true} />
                    </div>
                    <span className="px-gutter-sm py-gutter-xs rounded-full bg-surface-container-low text-on-surface-variant border border-outline-variant font-label text-label-sm">
                      {tDemo(card.badgeKey)}
                    </span>
                  </div>

                  <div className="flex flex-col gap-gutter-xs">
                    <h2 className="font-headline text-title-lg text-on-surface">
                      {tDemo(card.titleKey)}
                    </h2>
                    <p className="font-body text-body-md text-on-surface-variant">
                      {tDemo(card.descKey)}
                    </p>
                  </div>

                  <div className="pt-gutter-xs border-t border-outline-variant/60 flex flex-col gap-gutter-xs">
                    <span className="font-title text-title-md text-on-surface">
                      {card.name}
                    </span>
                    <span className="font-mono text-label-sm text-on-surface-variant break-all">
                      {card.identifier}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={loadingPortal !== null}
                  onClick={() => handleEnterDemo(card.portal)}
                  className="w-full px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary disabled:opacity-60 transition-colors duration-state-change font-label text-label-lg"
                >
                  {isLoading ? tDemo("entering") : tDemo("enterPortal")}
                </button>
              </div>
            );
          })}
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-5xl w-full mx-auto flex items-center justify-center gap-gutter-xs text-on-surface-variant">
        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden={true} />
        <span className="font-label text-label-sm">{tAuth("sovereignNotice")}</span>
      </footer>
    </div>
  );
}
