"use client";

import React, { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import type { TermCode } from "@prisma/client";
import { Calendar, ClipboardList } from "lucide-react";
import {
  AppShell,
  type AppShellNotification,
  type TermSummary,
} from "@/components/layout/AppShell";
import type { Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";
import type { HomeworkItem } from "@/components/homework/TeacherHomeworkClient";

export interface HomeworkLinkedChildOption {
  id: string;
  fullName: string;
  className: string;
}

interface StudentHomeworkClientProps {
  role: "STUDENT" | "PARENT";
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: TermCode;
  unreadMailCount: number;
  notifications: AppShellNotification[];
  initialHomework: HomeworkItem[];
  classNameBadge?: string | null;
  linkedChildren?: HomeworkLinkedChildOption[];
  initialSelectedChildId?: string;
}

export function StudentHomeworkClient({
  role,
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  initialHomework,
  classNameBadge,
  linkedChildren = [],
  initialSelectedChildId = "",
}: StudentHomeworkClientProps) {
  const t = useTranslations("homework");
  const tCommon = useTranslations("common");

  const [selectedTerm, setSelectedTerm] = useState<TermCode>(activeTerm);
  const [selectedChildId, setSelectedChildId] = useState(initialSelectedChildId);
  const [homework, setHomework] = useState<HomeworkItem[]>(initialHomework);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const initials =
    `${sessionUser.firstName.charAt(0)}${sessionUser.lastName.charAt(0)}`.toUpperCase();

  const getLocalizedSubjectName = useCallback(
    (sub: { nameFr: string; nameAr: string; nameEn: string }) => {
      if (locale === "ar") return sub.nameAr;
      if (locale === "en") return sub.nameEn;
      return sub.nameFr;
    },
    [locale]
  );

  const formatDate = useCallback(
    (iso: string) => {
      try {
        return new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : locale, {
          dateStyle: "medium",
          timeZone: "UTC",
        }).format(new Date(iso));
      } catch {
        return iso.slice(0, 10);
      }
    },
    [locale]
  );

  const handleSelectChild = async (nextChildId: string) => {
    setSelectedChildId(nextChildId);
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/homework?studentId=${encodeURIComponent(nextChildId)}`
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("genericError"));
        return;
      }
      setHomework(data.homework ?? []);
    } catch {
      setErrorMsg(t("genericError"));
    } finally {
      setLoading(false);
    }
  };

  const selectedChild = linkedChildren.find((c) => c.id === selectedChildId);
  const contextBadge =
    role === "PARENT"
      ? selectedChild?.className || t("contextParent")
      : classNameBadge || t("contextStudent");

  const pageTitle =
    role === "PARENT" ? t("parentPageTitle") : t("studentPageTitle");
  const pageSubtitle =
    role === "PARENT" ? t("parentPageSubtitle") : t("studentPageSubtitle");

  return (
    <AppShell
      role={role}
      locale={locale}
      schoolName={schoolName}
      schoolYear={schoolYear}
      user={{
        id: sessionUser.id,
        fullName: `${sessionUser.firstName} ${sessionUser.lastName}`,
        identifier: sessionUser.identifier,
        initials,
      }}
      pageTitle={pageTitle}
      contextBadge={contextBadge}
      trimesters={trimesters}
      activeTerm={selectedTerm}
      onTermChange={setSelectedTerm}
      unreadMailCount={unreadMailCount}
      notifications={notifications}
      childSelector={
        role === "PARENT" && linkedChildren.length > 0
          ? {
              children: linkedChildren,
              selectedChildId,
              onSelectChild: handleSelectChild,
            }
          : undefined
      }
    >
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-xs">
        <h2 className="font-headline text-headline-md text-on-surface">
          {pageTitle}
        </h2>
        <p className="font-body text-body-md text-on-surface-variant">
          {pageSubtitle}
        </p>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="p-gutter-md rounded-md bg-error-container text-on-error-container border border-outline-variant font-label text-label-lg"
        >
          {errorMsg}
        </div>
      )}

      {role === "PARENT" && linkedChildren.length === 0 ? (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
          {t("noLinkedChildren")}
        </section>
      ) : role === "STUDENT" && !classNameBadge ? (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
          {t("noClassAssigned")}
        </section>
      ) : loading ? (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
          {tCommon("loading")}
        </section>
      ) : homework.length === 0 ? (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col items-center gap-gutter-sm text-center">
          <ClipboardList
            className="w-8 h-8 text-on-surface-variant"
            aria-hidden={true}
          />
          <p className="font-body text-body-md text-on-surface-variant">
            {t("noHomeworkYet")}
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {homework.map((hw) => {
            const isOverdue =
              new Date(hw.dueDate).getTime() <
              new Date(new Date().toISOString().slice(0, 10)).getTime();

            return (
              <article
                key={hw.id}
                className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                    <span className="px-gutter-sm py-0.5 rounded-full bg-surface-container-low border border-outline-variant text-primary-container font-label text-label-sm">
                      {getLocalizedSubjectName(hw.classSubject.subject)}
                    </span>
                    <span
                      className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-sm tabular-nums ${
                        isOverdue
                          ? "bg-warning-container text-on-warning-container"
                          : "bg-success-container text-on-success-container"
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                      <span>
                        {isOverdue
                          ? t("overdueBadge", { date: formatDate(hw.dueDate) })
                          : t("dueBadge", { date: formatDate(hw.dueDate) })}
                      </span>
                    </span>
                  </div>

                  <h3 className="font-title text-title-lg text-on-surface">
                    {hw.title}
                  </h3>
                  <p className="font-body text-body-md text-on-surface whitespace-pre-line">
                    {hw.description}
                  </p>
                </div>

                <footer className="pt-gutter-sm border-t border-outline-variant flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    {hw.classSubject.teacher.firstName}{" "}
                    {hw.classSubject.teacher.lastName}
                  </span>
                  <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                    {t("publishedOn", { date: formatDate(hw.createdAt) })}
                  </span>
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
