"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import type { AttendanceRole, AttendanceStatus, TermCode, TermStatus } from "@prisma/client";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  GraduationCap,
  Lock,
  LockOpen,
  Mail,
  Users,
} from "lucide-react";
import { Link } from "@/i18n/routing";
import {
  AppShell,
  type AppShellNotification,
  type TermSummary,
} from "@/components/layout/AppShell";
import type { Locale } from "@/i18n/request";
import type { SessionUser } from "@/lib/auth/session";

export interface AdminDashboardKpis {
  studentsCount: number;
  teachersCount: number;
  classesCount: number;
  pendingJustificationsCount: number;
}

export interface AdminPendingAttendanceRow {
  id: string;
  date: string;
  status: AttendanceStatus;
  role: AttendanceRole;
  targetUser: {
    firstName: string;
    lastName: string;
    identifier: string;
  };
  slotLabel: string | null;
}

interface AdminDashboardClientProps {
  locale: Locale;
  sessionUser: SessionUser;
  schoolName: string;
  schoolYear: string;
  trimesters: TermSummary[];
  activeTerm: TermCode;
  unreadMailCount: number;
  notifications: AppShellNotification[];
  kpis: AdminDashboardKpis;
  termRecords: Array<{
    code: TermCode;
    status: TermStatus;
    openedAt: string | null;
    closedAt: string | null;
  }>;
  recentPendingAttendance: AdminPendingAttendanceRow[];
}

export function AdminDashboardClient({
  locale,
  sessionUser,
  schoolName,
  schoolYear,
  trimesters,
  activeTerm,
  unreadMailCount,
  notifications,
  kpis,
  termRecords,
  recentPendingAttendance,
}: AdminDashboardClientProps) {
  const t = useTranslations("dashboard");
  const tTrimesters = useTranslations("trimesters");
  const tRoles = useTranslations("roles");
  const tNav = useTranslations("nav");
  const tAttendance = useTranslations("attendance");

  const [selectedTerm, setSelectedTerm] = useState<TermCode>(activeTerm);

  const initials =
    `${sessionUser.firstName.charAt(0)}${sessionUser.lastName.charAt(0)}`.toUpperCase();

  const contextBadge = sessionUser.adminType
    ? `${tRoles("ADMIN")} · ${tRoles(sessionUser.adminType)}`
    : tRoles("ADMIN");

  const formatShortDate = (iso: string) =>
    new Date(iso).toLocaleDateString(
      locale === "ar" ? "ar-DZ" : locale === "en" ? "en-GB" : "fr-FR",
      { day: "2-digit", month: "short" }
    );

  const quickLinks = [
    { href: "/admin/accounts", label: tNav("accounts"), icon: Users },
    { href: "/admin/classes", label: tNav("classes"), icon: BookOpen },
    { href: "/admin/schedule", label: tNav("timetable"), icon: CalendarDays },
    { href: "/admin/terms", label: tNav("terms"), icon: Lock },
    { href: "/admin/records", label: tNav("records"), icon: FolderKanban },
    { href: "/admin/attendance", label: tNav("attendance"), icon: CheckSquare },
    { href: "/admin/messages", label: tNav("mail"), icon: Mail },
  ];

  return (
    <AppShell
      role="ADMIN"
      adminType={sessionUser.adminType}
      locale={locale}
      schoolName={schoolName}
      schoolYear={schoolYear}
      user={{
        id: sessionUser.id,
        fullName: `${sessionUser.firstName} ${sessionUser.lastName}`,
        identifier: sessionUser.identifier,
        initials,
      }}
      pageTitle={t("adminTitle")}
      contextBadge={contextBadge}
      trimesters={trimesters}
      activeTerm={selectedTerm}
      onTermChange={setSelectedTerm}
      unreadMailCount={unreadMailCount}
      notifications={notifications}
    >
      {/* Top School KPI Strip */}
      <section
        aria-label={t("schoolKpisLabel")}
        className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
      >
        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-xs">
            <h2 className="font-title text-title-md text-on-surface-variant">
              {t("kpiStudents")}
            </h2>
            <GraduationCap className="w-4 h-4 text-primary-container shrink-0" aria-hidden={true} />
          </header>
          <span className="font-display text-display-lg-mobile text-on-surface tabular-nums font-mono">
            {kpis.studentsCount}
          </span>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-xs">
            <h2 className="font-title text-title-md text-on-surface-variant">
              {t("kpiTeachers")}
            </h2>
            <Users className="w-4 h-4 text-primary-container shrink-0" aria-hidden={true} />
          </header>
          <span className="font-display text-display-lg-mobile text-on-surface tabular-nums font-mono">
            {kpis.teachersCount}
          </span>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-xs">
            <h2 className="font-title text-title-md text-on-surface-variant">
              {t("kpiClasses")}
            </h2>
            <BookOpen className="w-4 h-4 text-primary-container shrink-0" aria-hidden={true} />
          </header>
          <span className="font-display text-display-lg-mobile text-on-surface tabular-nums font-mono">
            {kpis.classesCount}
          </span>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between gap-gutter-xs">
            <h2 className="font-title text-title-md text-on-surface-variant">
              {t("kpiPendingAbsences")}
            </h2>
            <CheckSquare className="w-4 h-4 text-warning shrink-0" aria-hidden={true} />
          </header>
          <span className="font-display text-display-lg-mobile text-on-surface tabular-nums font-mono">
            {kpis.pendingJustificationsCount}
          </span>
        </article>
      </section>

      {/* Sequential Trimester Status Bar (T1 -> T2 -> T3) */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-col gap-gutter-xs">
            <h2 className="font-headline text-headline-md text-on-surface">
              {t("trimesterStatusBarTitle")}
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              {t("trimesterStatusBarSubtitle")}
            </p>
          </div>
          <Link
            href="/admin/terms"
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg transition-colors duration-state-change"
          >
            <span>{t("manageTermsBtn")}</span>
            <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden={true} />
          </Link>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
          {termRecords.map((term) => {
            const badgeStyle =
              term.status === "OPEN"
                ? "bg-success-container text-on-success-container"
                : term.status === "CLOSED"
                  ? "bg-secondary-container text-on-secondary-container"
                  : "bg-error-container text-on-error-container";

            return (
              <div
                key={term.code}
                className="p-gutter-md rounded bg-surface-container-low border border-outline-variant flex items-center justify-between gap-gutter-sm"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-title text-title-lg text-on-surface">
                    {tTrimesters(term.code)}
                  </span>
                  <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                    {term.closedAt
                      ? formatShortDate(term.closedAt)
                      : term.openedAt
                        ? formatShortDate(term.openedAt)
                        : "—"}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${badgeStyle}`}
                >
                  {term.status === "OPEN" ? (
                    <LockOpen className="w-3.5 h-3.5" aria-hidden={true} />
                  ) : (
                    <Lock className="w-3.5 h-3.5" aria-hidden={true} />
                  )}
                  <span>{tTrimesters(term.status)}</span>
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Main 12-Col Split: Justification Queue + Quick Portal Links */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-headline-md text-on-surface">
                {t("attendanceQueueTitle")}
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                {sessionUser.adminType === "VIE_SCOLAIRE"
                  ? tAttendance("vieScolaireOnlyNotice")
                  : tAttendance("directionReadOnlyNotice")}
              </p>
            </div>
            <Link
              href="/admin/attendance"
              className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-primary-container hover:underline shrink-0"
            >
              <span>{t("openAttendanceLink")}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" aria-hidden={true} />
            </Link>
          </header>

          {recentPendingAttendance.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant">
              {t("noPendingAbsences")}
            </p>
          ) : (
            <ul className="divide-y divide-outline-variant">
              {recentPendingAttendance.map((row) => (
                <li
                  key={row.id}
                  className="py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
                >
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <span className="font-title text-title-md text-on-surface truncate">
                      {row.targetUser.firstName} {row.targetUser.lastName}
                    </span>
                    <span className="font-mono text-label-sm text-on-surface-variant truncate">
                      {row.targetUser.identifier}
                      {row.slotLabel ? ` · ${row.slotLabel}` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-gutter-xs shrink-0">
                    <span className="px-gutter-sm py-0.5 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface-variant">
                      {row.role === "TEACHER"
                        ? tAttendance("roleTeacher")
                        : tAttendance("roleStudent")}
                    </span>
                    <span
                      className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                        row.status === "ABSENT"
                          ? "bg-error-container text-on-error-container"
                          : "bg-warning-container text-on-warning-container"
                      }`}
                    >
                      {tAttendance(`statuses.${row.status}`)}
                    </span>
                    <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                      {formatShortDate(row.date)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <h2 className="font-headline text-headline-md text-on-surface">
            {t("quickPortalLinksTitle")}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-gutter-sm">
            {quickLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant hover:bg-surface-container transition-colors duration-state-change flex items-center justify-between gap-gutter-sm"
                >
                  <span className="flex items-center gap-gutter-sm min-w-0">
                    <Icon
                      className="w-4 h-4 text-primary-container shrink-0"
                      aria-hidden={true}
                    />
                    <span className="font-title text-title-md text-on-surface truncate">
                      {item.label}
                    </span>
                  </span>
                  <ArrowRight
                    className="w-4 h-4 text-on-surface-variant shrink-0 rtl:rotate-180"
                    aria-hidden={true}
                  />
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
