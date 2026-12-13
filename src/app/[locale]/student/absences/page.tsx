import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import {
  StudentAbsencesClient,
  type AttendanceRecordItem,
} from "@/components/attendance/StudentAbsencesClient";

export const dynamic = "force-dynamic";

interface StudentAbsencesPageProps {
  params: Promise<{ locale: string }>;
}

export default async function StudentAbsencesPage({
  params,
}: StudentAbsencesPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["STUDENT"]);

  const [enrollment, attendancesRaw] = await Promise.all([
    prisma.studentEnrollment.findFirst({
      where: {
        studentId: ctx.session.id,
        isActive: true,
        class: { schoolId: ctx.school.id },
      },
      orderBy: { startDate: "desc" },
      select: { class: { select: { name: true } } },
    }),
    prisma.attendance.findMany({
      where: {
        schoolId: ctx.school.id,
        targetUserId: ctx.session.id,
        role: "STUDENT",
      },
      include: {
        targetUser: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            identifier: true,
            role: true,
          },
        },
        recordedBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            identifier: true,
            role: true,
          },
        },
        justifiedBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            identifier: true,
            adminType: true,
          },
        },
        scheduleSlot: {
          select: {
            id: true,
            dayOfWeek: true,
            startTime: true,
            endTime: true,
            room: true,
            classSubject: {
              select: {
                id: true,
                classId: true,
                teacherId: true,
                class: {
                  select: {
                    id: true,
                    name: true,
                    level: true,
                    academicYear: true,
                  },
                },
                subject: {
                  select: {
                    id: true,
                    nameFr: true,
                    nameAr: true,
                    nameEn: true,
                  },
                },
                teacher: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    identifier: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const initialAttendances: AttendanceRecordItem[] = attendancesRaw.map((row) => ({
    id: row.id,
    targetUserId: row.targetUserId,
    role: row.role,
    scheduleSlotId: row.scheduleSlotId,
    date: row.date.toISOString(),
    status: row.status,
    justificationNote: row.justificationNote,
    justifiedAt: row.justifiedAt ? row.justifiedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    targetUser: row.targetUser,
    recordedBy: row.recordedBy,
    justifiedBy: row.justifiedBy,
    scheduleSlot: row.scheduleSlot,
  }));

  return (
    <StudentAbsencesClient
      role="STUDENT"
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialAttendances={initialAttendances}
      classNameBadge={enrollment?.class.name ?? null}
    />
  );
}
