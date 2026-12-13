"use client";

import React, { useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { AttendanceRole, AttendanceStatus, TermCode } from "@prisma/client";
import { CalendarX2, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import {
  AppShell,
  type AppShellNotification,
  type TermSummary,
} from "@/components/layout/AppShell";
import type { Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";

export interface AttendanceRecordItem {
  id: string;
  targetUserId: string;
  role: AttendanceRole;
  scheduleSlotId: string | null;
  date: string;
  status: AttendanceStatus;
  justificationNote: string | null;
  justifiedAt: string | null;
  createdAt: string;
  targetUser: {
    id: string;
    firstName: string;
    lastName: string;
    identifier: string;
    role: string;
  };
  recordedBy: {
    id: string;
    firstName: string;
    lastName: string;
    identifier: string;
    role: string;
  };
  justifiedBy: {
    id: string;
    firstName: string;
    lastName: string;
    identifier: string;
    adminType: string | null;
  } | null;
  scheduleSlot: {
    id: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    room: string;
    classSubject: {
      id: string;
      classId: string;
      teacherId: string;
      class: {
        id: string;
        name: string;
        level: string;
        academicYear: string;
      };
      subject: {
        id: string;
        nameFr: string;
        nameAr: string;
        nameEn: string;
      };
      teacher: {
        id: string;
        firstName: string;
        lastName: string;
        identifier: string;
      };
    };
  } | null;
}

export interface AttendanceLinkedChildOption {
  id: string;
  fullName: string;
  className: string;
}

interface StudentAbsencesClientProps {
  role: "STUDENT" | "PARENT";
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: TermCode;
  unreadMailCount: number;
  notifications: AppShellNotification[];
  initialAttendances: AttendanceRecordItem[];
  classNameBadge?: string | null;
  linkedChildren?: AttendanceLinkedChildOption[];
  initialSelectedChildId?: string;
}

export function getStatusBadgeClass(status: AttendanceStatus): string {
  switch (status) {
    case "PRESENT":
      return "bg-success-container text-on-success-container";
    case "ABSENT":
      return "bg-error-container text-on-error-container";
    case "LATE":
      return "bg-warning-container text-on-warning-container";
    case "EXCUSED":
      return "bg-secondary-container text-on-secondary-container";
  }
}

export function StudentAbsencesClient({
  role,
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  initialAttendances,
  classNameBadge,
  linkedChildren = [],
  initialSelectedChildId = "",
}: StudentAbsencesClientProps) {
  const t = useTranslations("attendance");
  const tDays = useTranslations("schedule.days");
  const tCommon = useTranslations("common");

  const [selectedTerm, setSelectedTerm] = useState<TermCode>(activeTerm);
  const [selectedChildId, setSelectedChildId] = useState(initialSelectedChildId);
  const [attendances, setAttendances] =
    useState<AttendanceRecordItem[]>(initialAttendances);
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

  const counts = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;
    for (const row of attendances) {
      if (row.status === "PRESENT") present += 1;
      else if (row.status === "ABSENT") absent += 1;
      else if (row.status === "LATE") late += 1;
      else if (row.status === "EXCUSED") excused += 1;
    }
    return { present, absent, late, excused };
  }, [attendances]);

  const handleSelectChild = async (nextChildId: string) => {
    setSelectedChildId(nextChildId);
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/v1/attendance?studentId=${encodeURIComponent(nextChildId)}`
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? t("genericError"));
        return;
      }
      setAttendances(data.attendances ?? []);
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
      ) : loading ? (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
          {tCommon("loading")}
        </section>
      ) : (
        <>
          {/* Summary Strip */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg text-on-surface-variant">
                  {t("summaryAbsent")}
                </span>
                <CalendarX2 className="w-4 h-4 text-error" aria-hidden={true} />
              </div>
              <span className="font-headline text-headline-lg text-error font-mono tabular-nums">
                {counts.absent}
              </span>
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg text-on-surface-variant">
                  {t("summaryLate")}
                </span>
                <Clock className="w-4 h-4 text-warning" aria-hidden={true} />
              </div>
              <span className="font-headline text-headline-lg text-warning font-mono tabular-nums">
                {counts.late}
              </span>
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg text-on-surface-variant">
                  {t("summaryExcused")}
                </span>
                <ShieldCheck
                  className="w-4 h-4 text-secondary"
                  aria-hidden={true}
                />
              </div>
              <span className="font-headline text-headline-lg text-secondary font-mono tabular-nums">
                {counts.excused}
              </span>
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-lg text-on-surface-variant">
                  {t("summaryPresent")}
                </span>
                <CheckCircle2
                  className="w-4 h-4 text-success"
                  aria-hidden={true}
                />
              </div>
              <span className="font-headline text-headline-lg text-success font-mono tabular-nums">
                {counts.present}
              </span>
            </article>
          </section>

          {/* Attendance Table */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="w-full overflow-x-auto border border-outline-variant rounded">
              <table className="w-full text-start border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                      <span className="font-label text-label-sm text-on-surface-variant uppercase">
                        {t("colDate")}
                      </span>
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                      <span className="font-label text-label-sm text-on-surface-variant uppercase">
                        {t("colSubjectSlot")}
                      </span>
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                      <span className="font-label text-label-sm text-on-surface-variant uppercase">
                        {t("colStatus")}
                      </span>
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm text-start">
                      <span className="font-label text-label-sm text-on-surface-variant uppercase">
                        {t("colJustification")}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {attendances.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-gutter-md py-gutter-lg text-center font-body text-body-md text-on-surface-variant"
                      >
                        {t("noRecordsYet")}
                      </td>
                    </tr>
                  ) : (
                    attendances.map((row) => (
                      <tr
                        key={row.id}
                        className="hover:bg-surface-container-low transition-colors duration-state-change"
                      >
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-md tabular-nums text-on-surface whitespace-nowrap">
                          {formatDate(row.date)}
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          {row.scheduleSlot ? (
                            <div className="flex flex-col">
                              <span className="font-title text-title-md text-on-surface">
                                {getLocalizedSubjectName(
                                  row.scheduleSlot.classSubject.subject
                                )}
                              </span>
                              <span className="font-mono text-label-sm text-on-surface-variant tabular-nums">
                                {tDays(String(row.scheduleSlot.dayOfWeek))} ·{" "}
                                {row.scheduleSlot.startTime}–
                                {row.scheduleSlot.endTime} ·{" "}
                                {row.scheduleSlot.room}
                              </span>
                            </div>
                          ) : (
                            <span className="font-body text-body-md text-on-surface-variant">
                              —
                            </span>
                          )}
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          <span
                            className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${getStatusBadgeClass(
                              row.status
                            )}`}
                          >
                            {t(`statuses.${row.status}`)}
                          </span>
                        </td>
                        <td className="px-gutter-md py-gutter-sm">
                          {row.justificationNote ? (
                            <div className="flex flex-col">
                              <span className="font-body text-body-md text-on-surface">
                                {row.justificationNote}
                              </span>
                              {row.justifiedBy && (
                                <span className="font-label text-label-sm text-on-surface-variant">
                                  {t("justifiedByLabel", {
                                    name: `${row.justifiedBy.firstName} ${row.justifiedBy.lastName}`,
                                  })}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="font-body text-body-md text-on-surface-variant">
                              —
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </AppShell>
  );
}
