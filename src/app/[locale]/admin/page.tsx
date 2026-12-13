import type { TermCode } from "@prisma/client";
import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import {
  AdminDashboardClient,
  type AdminPendingAttendanceRow,
} from "@/components/dashboards/AdminDashboardClient";

export const dynamic = "force-dynamic";

interface AdminDashboardPageProps {
  params: Promise<{ locale: string }>;
}

const TERM_ORDER: Record<TermCode, number> = {
  T1: 1,
  T2: 2,
  T3: 3,
};

export default async function AdminDashboardPage({
  params,
}: AdminDashboardPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["ADMIN"]);

  const [
    studentsCount,
    teachersCount,
    classesCount,
    pendingJustificationsCount,
    termsRaw,
    pendingAttendanceRaw,
  ] = await Promise.all([
    prisma.user.count({
      where: {
        schoolId: ctx.school.id,
        role: "STUDENT",
        isActive: true,
      },
    }),
    prisma.user.count({
      where: {
        schoolId: ctx.school.id,
        role: "TEACHER",
        isActive: true,
      },
    }),
    prisma.class.count({
      where: {
        schoolId: ctx.school.id,
        academicYear: ctx.school.academicYear,
      },
    }),
    prisma.attendance.count({
      where: {
        schoolId: ctx.school.id,
        status: { in: ["ABSENT", "LATE"] },
      },
    }),
    prisma.term.findMany({
      where: {
        schoolId: ctx.school.id,
        academicYear: ctx.school.academicYear,
      },
      select: {
        code: true,
        status: true,
        openedAt: true,
        closedAt: true,
      },
    }),
    prisma.attendance.findMany({
      where: {
        schoolId: ctx.school.id,
        status: { in: ["ABSENT", "LATE"] },
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 6,
      select: {
        id: true,
        date: true,
        status: true,
        role: true,
        targetUser: {
          select: {
            firstName: true,
            lastName: true,
            identifier: true,
          },
        },
        scheduleSlot: {
          select: {
            classSubject: {
              select: {
                class: { select: { name: true } },
                subject: {
                  select: { nameFr: true, nameAr: true, nameEn: true },
                },
              },
            },
          },
        },
      },
    }),
  ]);

  const termRecords = [...termsRaw]
    .sort((a, b) => TERM_ORDER[a.code] - TERM_ORDER[b.code])
    .map((t) => ({
      code: t.code,
      status: t.status,
      openedAt: t.openedAt ? t.openedAt.toISOString() : null,
      closedAt: t.closedAt ? t.closedAt.toISOString() : null,
    }));

  const recentPendingAttendance: AdminPendingAttendanceRow[] =
    pendingAttendanceRaw.map((row) => {
      const cs = row.scheduleSlot?.classSubject;
      const subjectName = cs
        ? ctx.locale === "ar"
          ? cs.subject.nameAr
          : ctx.locale === "en"
            ? cs.subject.nameEn
            : cs.subject.nameFr
        : null;
      return {
        id: row.id,
        date: row.date.toISOString(),
        status: row.status,
        role: row.role,
        targetUser: row.targetUser,
        slotLabel: cs ? `${cs.class.name} · ${subjectName}` : null,
      };
    });

  return (
    <AdminDashboardClient
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      kpis={{
        studentsCount,
        teachersCount,
        classesCount,
        pendingJustificationsCount,
      }}
      termRecords={termRecords}
      recentPendingAttendance={recentPendingAttendance}
    />
  );
}
