import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import {
  AdminAttendanceClient,
  type AdminAttendanceUserOption,
} from "@/components/attendance/AdminAttendanceClient";
import type { AttendanceRecordItem } from "@/components/attendance/StudentAbsencesClient";

export const dynamic = "force-dynamic";

interface AdminAttendancePageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminAttendancePage({
  params,
}: AdminAttendancePageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["ADMIN"]);

  const [attendancesRaw, usersRaw, classes, slots] = await Promise.all([
    prisma.attendance.findMany({
      where: {
        schoolId: ctx.school.id,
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
    prisma.user.findMany({
      where: {
        schoolId: ctx.school.id,
        role: { in: ["TEACHER", "STUDENT"] },
        isActive: true,
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        identifier: true,
        role: true,
        enrollments: {
          where: {
            isActive: true,
            academicYear: ctx.school.academicYear,
          },
          orderBy: { startDate: "desc" },
          take: 1,
          select: {
            classId: true,
            class: { select: { name: true } },
          },
        },
      },
    }),
    prisma.class.findMany({
      where: {
        schoolId: ctx.school.id,
        academicYear: ctx.school.academicYear,
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.scheduleSlot.findMany({
      where: {
        classSubject: {
          class: {
            schoolId: ctx.school.id,
            academicYear: ctx.school.academicYear,
          },
        },
      },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      select: {
        id: true,
        dayOfWeek: true,
        startTime: true,
        endTime: true,
        room: true,
        classSubject: {
          select: {
            classId: true,
            teacherId: true,
            class: { select: { id: true, name: true } },
            subject: {
              select: { nameFr: true, nameAr: true, nameEn: true },
            },
          },
        },
      },
    }),
  ]);

  const teachers: AdminAttendanceUserOption[] = [];
  const students: AdminAttendanceUserOption[] = [];

  for (const u of usersRaw) {
    if (u.role === "TEACHER") {
      teachers.push({
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        identifier: u.identifier,
        role: "TEACHER",
      });
    } else if (u.role === "STUDENT") {
      students.push({
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        identifier: u.identifier,
        role: "STUDENT",
        activeClassId: u.enrollments[0]?.classId ?? null,
        activeClassName: u.enrollments[0]?.class.name ?? null,
      });
    }
  }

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
    <AdminAttendanceClient
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialAttendances={initialAttendances}
      teachers={teachers}
      students={students}
      classes={classes}
      slots={slots}
    />
  );
}
