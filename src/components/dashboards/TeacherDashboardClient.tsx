"use client";

import React, { useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { TermCode } from "@prisma/client";
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  Clock,
  Lock,
  LockOpen,
  Mail,
} from "lucide-react";
import { Link } from "@/i18n/routing";
import {
  AppShell,
  type AppShellNotification,
  type TermSummary,
} from "@/components/layout/AppShell";
import type { Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";

export interface TeacherAssignedClassSubject {
  id: string;
  coefficient: number;
  class: {
    id: string;
    name: string;
    level: string;
    studentCount: number;
  };
  subject: {
    id: string;
    nameFr: string;
    nameAr: string;
    nameEn: string;
  };
}

export interface TeacherScheduleSlotItem {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string;
  classSubject: {
    class: { id: string; name: string };
    subject: { id: string; nameFr: string; nameAr: string; nameEn: string };
  };
}

interface TeacherDashboardClientProps {
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: TermCode;
  unreadMailCount: number;
  notifications: AppShellNotification[];
  classSubjects: TeacherAssignedClassSubject[];
  scheduleSlots: TeacherScheduleSlotItem[];
  homeworkCount: number;
  evaluationsCountByTerm: Record<"T1" | "T2" | "T3", number>;
}

export function TeacherDashboardClient({
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  classSubjects,
  scheduleSlots,
  homeworkCount,
  evaluationsCountByTerm,
}: TeacherDashboardClientProps) {
  const t = useTranslations("dashboard");
  const tTrimesters = useTranslations("trimesters");
  const tSchedule = useTranslations("schedule");

  const [selectedTerm, setSelectedTerm] = useState<TermCode>(activeTerm);
  const evaluationsCount = evaluationsCountByTerm[selectedTerm] ?? 0;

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

  const selectedTermSummary =
    trimesters.find((tr) => tr.code === selectedTerm) ?? trimesters[0];

  const distinctClassesCount = useMemo(
    () => new Set(classSubjects.map((cs) => cs.class.id)).size,
    [classSubjects]
  );

  const { targetDay, daySlots } = useMemo(() => {
    const jsDay = new Date().getDay();
    const initialDay = jsDay >= 0 && jsDay <= 4 ? jsDay : 0;
    const forToday = scheduleSlots.filter((s) => s.dayOfWeek === initialDay);
    if (forToday.length > 0 || scheduleSlots.length === 0) {
      return { targetDay: initialDay, daySlots: forToday };
    }
    const nextDay =
      scheduleSlots.find((s) => s.dayOfWeek >= initialDay)?.dayOfWeek ??
      scheduleSlots[0].dayOfWeek;
    return {
      targetDay: nextDay,
      daySlots: scheduleSlots.filter((s) => s.dayOfWeek === nextDay),
    };
  }, [scheduleSlots]);

  return (
    <AppShell
      role="TEACHER"
      locale={locale}
      schoolName={schoolName}
      schoolYear={schoolYear}
      user={{
        id: sessionUser.id,
        fullName: `${sessionUser.firstName} ${sessionUser.lastName}`,
        identifier: sessionUser.identifier,
        initials,
      }}
      pageTitle={t("teacherTitle")}
      contextBadge={t("teacherClassesBadge", { count: distinctClassesCount })}
      trimesters={trimesters}
      activeTerm={selectedTerm}
      onTermChange={setSelectedTerm}
      unreadMailCount={unreadMailCount}
      notifications={notifications}
    >
      {/* Top KPI Strip */}
      <section
        aria-label={t("teacherOverviewLabel")}
        className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch"
      >
        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-title text-title-md text-on-surface-variant">
              {t("activeTermCardTitle")}
            </h2>
            <span
              className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                selectedTermSummary?.status === "OPEN"
                  ? "bg-success-container text-on-success-container"
                  : "bg-error-container text-on-error-container"
              }`}
            >
              {selectedTermSummary?.status === "OPEN" ? (
                <LockOpen className="w-3.5 h-3.5" aria-hidden={true} />
              ) : (
                <Lock className="w-3.5 h-3.5" aria-hidden={true} />
              )}
              <span>
                {tTrimesters(selectedTerm)} ·{" "}
                {tTrimesters(selectedTermSummary?.status ?? "OPEN")}
              </span>
            </span>
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums font-mono">
              {evaluationsCount}
            </span>
            <span className="font-body text-body-md text-on-surface-variant">
              {t("evaluationsInTermLabel")}
            </span>
          </div>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-title text-title-md text-on-surface-variant">
              {t("assignmentsCardTitle")}
            </h2>
            <BookOpen className="w-4 h-4 text-primary-container shrink-0" aria-hidden={true} />
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-headline text-headline-lg text-on-surface tabular-nums font-mono">
              {classSubjects.length}
            </span>
            <span className="font-body text-body-md text-on-surface-variant tabular-nums">
              {t("acrossClassesLabel", { count: distinctClassesCount })}
            </span>
          </div>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-title text-title-md text-on-surface-variant">
              {t("mailAndHomeworkTitle")}
            </h2>
            <Mail className="w-4 h-4 text-primary-container shrink-0" aria-hidden={true} />
          </header>
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-baseline gap-gutter-sm">
              <span className="font-headline text-headline-lg text-on-surface tabular-nums font-mono">
                {unreadMailCount}
              </span>
              <span className="font-body text-body-md text-on-surface-variant">
                {t("unreadMessagesLabel")}
              </span>
            </div>
            <span className="font-body text-body-md text-on-surface-variant tabular-nums">
              {t("publishedHomeworkCount", { count: homeworkCount })}
            </span>
          </div>
        </article>
      </section>

      {/* Quick Actions Strip */}
      <section
        aria-label={t("quickActionsTitle")}
        className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md"
      >
        <Link
          href="/teacher/grades"
          className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md hover:bg-surface-container-low transition-colors duration-state-change flex items-center justify-between gap-gutter-sm"
        >
          <span className="flex items-center gap-gutter-sm min-w-0">
            <span className="w-9 h-9 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <Award className="w-4 h-4" aria-hidden={true} />
            </span>
            <span className="font-title text-title-md text-on-surface truncate">
              {t("actionEnterGrades")}
            </span>
          </span>
          <ArrowRight className="w-4 h-4 text-on-surface-variant shrink-0 rtl:rotate-180" aria-hidden={true} />
        </Link>

        <Link
          href="/teacher/attendance"
          className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md hover:bg-surface-container-low transition-colors duration-state-change flex items-center justify-between gap-gutter-sm"
        >
          <span className="flex items-center gap-gutter-sm min-w-0">
            <span className="w-9 h-9 rounded bg-surface-container text-primary-container flex items-center justify-center shrink-0">
              <CheckSquare className="w-4 h-4" aria-hidden={true} />
            </span>
            <span className="font-title text-title-md text-on-surface truncate">
              {t("actionRollCall")}
            </span>
          </span>
          <ArrowRight className="w-4 h-4 text-on-surface-variant shrink-0 rtl:rotate-180" aria-hidden={true} />
        </Link>

        <Link
          href="/teacher/homework"
          className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md hover:bg-surface-container-low transition-colors duration-state-change flex items-center justify-between gap-gutter-sm"
        >
          <span className="flex items-center gap-gutter-sm min-w-0">
            <span className="w-9 h-9 rounded bg-surface-container text-primary-container flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" aria-hidden={true} />
            </span>
            <span className="font-title text-title-md text-on-surface truncate">
              {t("actionPublishHomework")}
            </span>
          </span>
          <ArrowRight className="w-4 h-4 text-on-surface-variant shrink-0 rtl:rotate-180" aria-hidden={true} />
        </Link>

        <Link
          href="/teacher/messages"
          className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md hover:bg-surface-container-low transition-colors duration-state-change flex items-center justify-between gap-gutter-sm"
        >
          <span className="flex items-center gap-gutter-sm min-w-0">
            <span className="w-9 h-9 rounded bg-surface-container text-primary-container flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" aria-hidden={true} />
            </span>
            <span className="font-title text-title-md text-on-surface truncate">
              {t("actionInternalMail")}
            </span>
          </span>
          <ArrowRight className="w-4 h-4 text-on-surface-variant shrink-0 rtl:rotate-180" aria-hidden={true} />
        </Link>
      </section>

      {/* Main 12-Col Grid: Assigned Classes & Coefficients + Today's Timetable Slots */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-on-surface">
              {t("assignedSubjectsTitle")}
            </h2>
            <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
              {classSubjects.length}
            </span>
          </header>

          {classSubjects.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant">
              {t("noTeacherAssignments")}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant text-on-surface-variant font-label text-label-sm">
                    <th className="py-gutter-sm pe-gutter-sm text-start">
                      {t("colClass")}
                    </th>
                    <th className="py-gutter-sm px-gutter-sm text-start">
                      {t("colSubject")}
                    </th>
                    <th className="py-gutter-sm px-gutter-sm text-end">
                      {t("colCoeff")}
                    </th>
                    <th className="py-gutter-sm ps-gutter-sm text-end">
                      {t("colStudents")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {classSubjects.map((cs) => (
                    <tr key={cs.id} className="hover:bg-surface-container-low">
                      <td className="py-gutter-sm pe-gutter-sm font-title text-title-md text-on-surface">
                        {cs.class.name}
                      </td>
                      <td className="py-gutter-sm px-gutter-sm font-body text-body-md text-on-surface">
                        {getLocalizedSubjectName(cs.subject)}
                      </td>
                      <td className="py-gutter-sm px-gutter-sm text-end font-mono text-mono-md text-primary-container tabular-nums">
                        {cs.coefficient}
                      </td>
                      <td className="py-gutter-sm ps-gutter-sm text-end font-mono text-mono-md text-on-surface-variant tabular-nums">
                        {cs.class.studentCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs">
              <CalendarDays className="w-5 h-5 text-primary-container shrink-0" aria-hidden={true} />
              <h2 className="font-title text-title-lg text-on-surface">
                {t("scheduleSectionTitle")} ·{" "}
                {tSchedule(`days.${String(targetDay)}` as "days.0")}
              </h2>
            </div>
            <Link
              href="/teacher/schedule"
              className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-primary-container hover:underline"
            >
              <span>{t("fullTimetableLink")}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden={true} />
            </Link>
          </header>

          {daySlots.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant">
              {t("noSlotsToday")}
            </p>
          ) : (
            <ul className="flex flex-col gap-gutter-sm">
              {daySlots.map((slot) => (
                <li
                  key={slot.id}
                  className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-gutter-sm"
                >
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <span className="inline-flex items-center gap-gutter-xs font-mono text-mono-md text-primary-container tabular-nums">
                      <Clock className="w-3.5 h-3.5" aria-hidden={true} />
                      <span>
                        {slot.startTime} – {slot.endTime}
                      </span>
                    </span>
                    <span className="font-title text-title-md text-on-surface truncate">
                      {slot.classSubject.class.name} ·{" "}
                      {getLocalizedSubjectName(slot.classSubject.subject)}
                    </span>
                  </div>
                  <span className="px-gutter-sm py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-on-surface-variant shrink-0">
                    {tSchedule("roomBadge", { room: slot.room })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
