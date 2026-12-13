"use client";

import React, { useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { TermCode } from "@prisma/client";
import {
  ArrowRight,
  Award,
  Bell,
  CalendarDays,
  CalendarX2,
  ClipboardList,
  Clock,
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
import type {
  DashboardAttendanceSummary,
  DashboardHomeworkItem,
  DashboardScheduleSlot,
  StudentDashboardSummary,
} from "@/lib/dashboards/student-summary";

export interface DashboardLinkedChildOption {
  id: string;
  fullName: string;
  className: string;
}

interface StudentParentDashboardClientProps {
  role: "STUDENT" | "PARENT";
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: TermCode;
  unreadMailCount: number;
  notifications: AppShellNotification[];
  initialSummary: StudentDashboardSummary;
  linkedChildren?: DashboardLinkedChildOption[];
  initialSelectedChildId?: string;
}

export function StudentParentDashboardClient({
  role,
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  initialSummary,
  linkedChildren = [],
  initialSelectedChildId = "",
}: StudentParentDashboardClientProps) {
  const t = useTranslations("dashboard");
  const tSchedule = useTranslations("schedule");
  const tAttendance = useTranslations("attendance");
  const tTrimesters = useTranslations("trimesters");
  const tNotif = useTranslations("notifications");

  const [selectedTerm, setSelectedTerm] = useState<TermCode>(
    initialSummary.termCode ?? activeTerm
  );
  const [selectedChildId, setSelectedChildId] = useState(
    initialSelectedChildId
  );
  const [summary, setSummary] = useState<StudentDashboardSummary>(initialSummary);
  const [loading, setLoading] = useState(false);

  const basePortalPath = role === "PARENT" ? "/parent" : "/student";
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

  const handleTermChange = async (nextTerm: TermCode) => {
    setSelectedTerm(nextTerm);
    setLoading(true);
    try {
      const params = new URLSearchParams({ term: nextTerm });
      if (role === "PARENT" && selectedChildId) {
        params.set("studentId", selectedChildId);
      }
      const res = await fetch(`/api/v1/grades?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const subjects = Array.isArray(data.subjects) ? data.subjects : [];
        const totalCoeff = subjects.reduce(
          (acc: number, s: { coefficient: number }) => acc + (s.coefficient ?? 0),
          0
        );
        setSummary((prev) => ({
          ...prev,
          termCode: nextTerm,
          generalAverage: data.generalAverage ?? null,
          subjectCount: subjects.length,
          totalCoefficient: Math.round(totalCoeff * 100) / 100,
        }));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSelectChild = async (nextChildId: string) => {
    setSelectedChildId(nextChildId);
    setLoading(true);
    try {
      const qStudent = `studentId=${encodeURIComponent(nextChildId)}`;
      const [gradesRes, scheduleRes, homeworkRes, attendanceRes] =
        await Promise.all([
          fetch(
            `/api/v1/grades?term=${encodeURIComponent(selectedTerm)}&${qStudent}`
          ),
          fetch(`/api/v1/schedule?${qStudent}`),
          fetch(`/api/v1/homework?${qStudent}`),
          fetch(`/api/v1/attendance?${qStudent}`),
        ]);

      const gradesData = gradesRes.ok ? await gradesRes.json() : null;
      const scheduleData = scheduleRes.ok ? await scheduleRes.json() : null;
      const homeworkData = homeworkRes.ok ? await homeworkRes.json() : null;
      const attendanceData = attendanceRes.ok ? await attendanceRes.json() : null;

      const subjects = Array.isArray(gradesData?.subjects)
        ? gradesData.subjects
        : [];
      const totalCoeff = subjects.reduce(
        (acc: number, s: { coefficient: number }) => acc + (s.coefficient ?? 0),
        0
      );

      const slots: DashboardScheduleSlot[] = Array.isArray(scheduleData?.slots)
        ? scheduleData.slots
        : [];
      const hw: DashboardHomeworkItem[] = Array.isArray(homeworkData?.homework)
        ? homeworkData.homework.slice(0, 12)
        : [];

      const attRows = Array.isArray(attendanceData?.attendances)
        ? attendanceData.attendances
        : [];
      const attSummary: DashboardAttendanceSummary = {
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
        total: attRows.length,
        recentAbsences: [],
      };
      for (const r of attRows) {
        if (r.status === "PRESENT") attSummary.present += 1;
        else if (r.status === "ABSENT") attSummary.absent += 1;
        else if (r.status === "LATE") attSummary.late += 1;
        else if (r.status === "EXCUSED") attSummary.excused += 1;
      }
      attSummary.recentAbsences = attRows
        .filter((r: { status: string }) => r.status !== "PRESENT")
        .slice(0, 4)
        .map(
          (r: {
            id: string;
            date: string;
            status: DashboardAttendanceSummary["recentAbsences"][number]["status"];
            justificationNote: string | null;
            scheduleSlot?: {
              classSubject?: {
                subject?: { nameFr: string; nameAr: string; nameEn: string };
              };
            } | null;
          }) => ({
            id: r.id,
            date: r.date,
            status: r.status,
            justificationNote: r.justificationNote,
            subject: r.scheduleSlot?.classSubject?.subject ?? null,
          })
        );

      const childOption = linkedChildren.find((c) => c.id === nextChildId);

      setSummary({
        termCode: selectedTerm,
        activeClass:
          gradesData?.activeClass ??
          (childOption
            ? { id: "", name: childOption.className, level: "" }
            : null),
        generalAverage: gradesData?.generalAverage ?? null,
        subjectCount: subjects.length,
        totalCoefficient: Math.round(totalCoeff * 100) / 100,
        scheduleSlots: slots,
        homework: hw,
        attendance: attSummary,
      });
    } finally {
      setLoading(false);
    }
  };

  // Algerian week: 0=Sun..4=Thu. If Fri(5)/Sat(6), highlight Sunday(0) or earliest day with slots.
  const { targetDay, daySlots } = useMemo(() => {
    const jsDay = new Date().getDay();
    const initialDay = jsDay >= 0 && jsDay <= 4 ? jsDay : 0;
    const forToday = summary.scheduleSlots.filter(
      (s) => s.dayOfWeek === initialDay
    );
    if (forToday.length > 0 || summary.scheduleSlots.length === 0) {
      return { targetDay: initialDay, daySlots: forToday };
    }
    const nextDay =
      summary.scheduleSlots.find((s) => s.dayOfWeek >= initialDay)?.dayOfWeek ??
      summary.scheduleSlots[0].dayOfWeek;
    return {
      targetDay: nextDay,
      daySlots: summary.scheduleSlots.filter((s) => s.dayOfWeek === nextDay),
    };
  }, [summary.scheduleSlots]);

  const upcomingHomework = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const future = summary.homework.filter(
      (h) => new Date(h.dueDate).getTime() >= startOfToday.getTime()
    );
    return (future.length > 0 ? future : summary.homework).slice(0, 4);
  }, [summary.homework]);

  const attendanceRate = useMemo(() => {
    const { total, absent } = summary.attendance;
    if (total === 0) return null;
    const attended = total - absent;
    return Math.round((attended / total) * 1000) / 10;
  }, [summary.attendance]);

  const selectedChild = linkedChildren.find((c) => c.id === selectedChildId);
  const contextBadge =
    role === "PARENT"
      ? selectedChild?.className || summary.activeClass?.name || t("parentContext")
      : summary.activeClass?.name || t("studentContext");

  const pageTitle =
    role === "PARENT" ? t("parentTitle") : t("studentTitle");

  const formatShortDate = (iso: string) =>
    new Date(iso).toLocaleDateString(
      locale === "ar" ? "ar-DZ" : locale === "en" ? "en-GB" : "fr-FR",
      { day: "2-digit", month: "short" }
    );

  const formatNotificationTitle = (notif: AppShellNotification): string => {
    const termRaw = String(notif.payload?.term ?? "");
    const localizedTerm =
      termRaw === "T1" || termRaw === "T2" || termRaw === "T3"
        ? tTrimesters(termRaw)
        : termRaw;

    switch (notif.titleKey) {
      case "notifications.termClosed":
        return tNotif("termClosed", { term: localizedTerm });
      case "notifications.termOpened":
        return tNotif("termOpened", { term: localizedTerm });
      case "notifications.resultsPublished":
        return tNotif("resultsPublished", { term: localizedTerm });
      case "notifications.classTransferred":
        return tNotif("classTransferred", {
          toClassName: String(notif.payload?.toClassName ?? ""),
        });
      case "notifications.absenceJustified":
        return tNotif("absenceJustified");
      default:
        return notif.titleKey;
    }
  };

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
      onTermChange={handleTermChange}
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
      {role === "PARENT" && linkedChildren.length === 0 ? (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg text-center flex flex-col gap-gutter-xs">
          <h2 className="font-title text-title-lg text-on-surface">
            {t("noLinkedChildrenTitle")}
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            {t("noLinkedChildrenDesc")}
          </p>
        </section>
      ) : (
        <>
          {/* Top Academic Summary KPI Strip (Stitch 4-col strip) */}
          <section
            aria-label={t("academicSummaryLabel")}
            className="grid grid-cols-1 md:grid-cols-4 gap-gutter-md items-stretch"
          >
            {/* General Average Card (2 cols) */}
            <article className="md:col-span-2 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
              <header className="flex items-start justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <h2 className="font-title text-title-lg text-on-surface">
                    {t("generalAverageTitle")}
                  </h2>
                  <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                    {tTrimesters(selectedTerm)} ·{" "}
                    {t("subjectsAndCoeff", {
                      subjects: summary.subjectCount,
                      coeff: summary.totalCoefficient,
                    })}
                  </p>
                </div>
                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-surface-container-low text-primary-container border border-outline-variant shrink-0">
                  <Award className="w-3.5 h-3.5" aria-hidden={true} />
                  <span className="font-label text-label-sm">
                    {summary.activeClass?.name ?? "—"}
                  </span>
                </span>
              </header>

              <div className="flex items-end justify-between gap-gutter-md">
                <div className="flex items-baseline gap-gutter-sm">
                  <span className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface tabular-nums font-mono">
                    {loading
                      ? "…"
                      : summary.generalAverage !== null
                        ? summary.generalAverage.toFixed(2)
                        : "—"}
                  </span>
                  <span className="font-headline text-headline-md text-on-surface-variant tabular-nums font-mono">
                    / 20
                  </span>
                </div>
                <Link
                  href={`${basePortalPath}/grades`}
                  className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-primary-container hover:underline"
                >
                  <span>{t("viewGradesLink")}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden={true} />
                </Link>
              </div>
            </article>

            {/* Attendance Summary Card */}
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm">
                <h2 className="font-title text-title-md text-on-surface-variant">
                  {t("attendanceCardTitle")}
                </h2>
                <CalendarX2 className="w-4 h-4 text-primary-container shrink-0" aria-hidden={true} />
              </header>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-headline text-headline-lg text-on-surface tabular-nums font-mono">
                  {attendanceRate !== null ? `${attendanceRate}%` : "—"}
                </span>
                <span className="font-body text-body-md text-on-surface-variant tabular-nums">
                  {t("attendanceBreakdown", {
                    absent: summary.attendance.absent,
                    late: summary.attendance.late,
                    excused: summary.attendance.excused,
                  })}
                </span>
              </div>
              <Link
                href={`${basePortalPath}/absences`}
                className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-primary-container hover:underline"
              >
                <span>{t("viewAbsencesLink")}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden={true} />
              </Link>
            </article>

            {/* Unread Mail & Homework Count Card */}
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
                  {t("pendingHomeworkCount", { count: upcomingHomework.length })}
                </span>
              </div>
              <Link
                href={`${basePortalPath}/messages`}
                className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-primary-container hover:underline"
              >
                <span>{t("openMailLink")}</span>
                <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" aria-hidden={true} />
              </Link>
            </article>
          </section>

          {/* Main 12-Col Split: Today's Schedule + Homework & Notifications */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            {/* Schedule Slots (7 cols) */}
            <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
              <header className="flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-xs">
                  <CalendarDays className="w-5 h-5 text-primary-container shrink-0" aria-hidden={true} />
                  <h2 className="font-headline text-headline-md text-on-surface">
                    {t("scheduleSectionTitle")} ·{" "}
                    {tSchedule(`days.${String(targetDay)}` as "days.0")}
                  </h2>
                </div>
                <Link
                  href={`${basePortalPath}/schedule`}
                  className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-primary-container hover:underline"
                >
                  <span>{t("fullTimetableLink")}</span>
                  <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden={true} />
                </Link>
              </header>

              {daySlots.length === 0 ? (
                <p className="py-gutter-md font-body text-body-md text-on-surface-variant">
                  {t("noSlotsToday")}
                </p>
              ) : (
                <ul className="flex flex-col gap-gutter-sm">
                  {daySlots.map((slot) => (
                    <li
                      key={slot.id}
                      className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm"
                    >
                      <div className="flex items-center gap-gutter-md min-w-0">
                        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-surface-container-lowest border border-outline-variant font-mono text-mono-md text-primary-container tabular-nums shrink-0">
                          <Clock className="w-3.5 h-3.5" aria-hidden={true} />
                          <span>
                            {slot.startTime} – {slot.endTime}
                          </span>
                        </span>
                        <div className="flex flex-col min-w-0">
                          <span className="font-title text-title-md text-on-surface truncate">
                            {getLocalizedSubjectName(slot.classSubject.subject)}
                          </span>
                          <span className="font-body text-body-md text-on-surface-variant truncate">
                            {slot.classSubject.teacher.firstName}{" "}
                            {slot.classSubject.teacher.lastName}
                          </span>
                        </div>
                      </div>
                      <span className="px-gutter-sm py-0.5 rounded-full bg-surface-container-lowest border border-outline-variant font-label text-label-sm text-on-surface-variant shrink-0">
                        {tSchedule("roomBadge", { room: slot.room })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Right Column (5 cols): Upcoming Homework + Recent Notifications */}
            <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
              {/* Upcoming Homework */}
              <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <header className="flex items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-xs">
                    <ClipboardList className="w-5 h-5 text-primary-container shrink-0" aria-hidden={true} />
                    <h2 className="font-title text-title-lg text-on-surface">
                      {t("upcomingHomeworkTitle")}
                    </h2>
                  </div>
                  <Link
                    href={`${basePortalPath}/homework`}
                    className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-primary-container hover:underline"
                  >
                    <span>{t("viewAllLink")}</span>
                    <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden={true} />
                  </Link>
                </header>

                {upcomingHomework.length === 0 ? (
                  <p className="font-body text-body-md text-on-surface-variant">
                    {t("noUpcomingHomework")}
                  </p>
                ) : (
                  <ul className="flex flex-col gap-gutter-sm">
                    {upcomingHomework.map((hw) => (
                      <li
                        key={hw.id}
                        className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant flex items-start justify-between gap-gutter-sm"
                      >
                        <div className="flex flex-col gap-gutter-xs min-w-0">
                          <span className="font-label text-label-sm text-primary-container">
                            {getLocalizedSubjectName(hw.classSubject.subject)}
                          </span>
                          <span className="font-title text-title-md text-on-surface truncate">
                            {hw.title}
                          </span>
                        </div>
                        <span className="px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm tabular-nums shrink-0">
                          {formatShortDate(hw.dueDate)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Recent Notifications */}
              <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <header className="flex items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-xs">
                    <Bell className="w-5 h-5 text-primary-container shrink-0" aria-hidden={true} />
                    <h2 className="font-title text-title-lg text-on-surface">
                      {t("recentNotificationsTitle")}
                    </h2>
                  </div>
                  <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                    {notifications.filter((n) => n.readAt === null).length}{" "}
                    {t("unreadBadge")}
                  </span>
                </header>

                {notifications.length === 0 ? (
                  <p className="font-body text-body-md text-on-surface-variant">
                    {t("noRecentNotifications")}
                  </p>
                ) : (
                  <ul className="divide-y divide-outline-variant">
                    {notifications.slice(0, 5).map((notif) => (
                      <li
                        key={notif.id}
                        className="py-gutter-sm flex items-start justify-between gap-gutter-sm"
                      >
                        <div className="flex flex-col gap-gutter-xs min-w-0">
                          <span className="font-title text-title-md text-on-surface">
                            {formatNotificationTitle(notif)}
                          </span>
                          <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                            {formatShortDate(notif.createdAt)}
                          </span>
                        </div>
                        {notif.readAt === null && (
                          <span
                            aria-hidden={true}
                            className="mt-1.5 w-2 h-2 rounded-full bg-primary-container shrink-0"
                          />
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                {summary.attendance.recentAbsences.length > 0 && (
                  <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      {t("recentAbsencesLabel")}
                    </span>
                    <div className="flex flex-wrap gap-gutter-xs">
                      {summary.attendance.recentAbsences.map((a) => (
                        <span
                          key={a.id}
                          className="px-gutter-sm py-0.5 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface tabular-nums"
                        >
                          {formatShortDate(a.date)} ·{" "}
                          {tAttendance(`statuses.${a.status}`)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
