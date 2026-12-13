import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import {
  StudentAbsencesClient,
  type AttendanceLinkedChildOption,
  type AttendanceRecordItem,
} from "@/components/attendance/StudentAbsencesClient";

export const dynamic = "force-dynamic";

interface ParentAbsencesPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ studentId?: string }>;
}

export default async function ParentAbsencesPage({
  params,
  searchParams,
}: ParentAbsencesPageProps) {
  const { locale } = await params;
  const resolvedSearchParams = await searchParams;
  const ctx = await loadPortalContext(locale, ["PARENT"]);

  const links = await prisma.parentStudent.findMany({
    where: {
      parentId: ctx.session.id,
      student: {
        schoolId: ctx.school.id,
        role: "STUDENT",
      },
    },
    orderBy: [
      { createdAt: "asc" },
      { student: { firstName: "asc" } },
      { studentId: "asc" },
    ],
    select: {
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          enrollments: {
            where: {
              isActive: true,
              class: { schoolId: ctx.school.id },
            },
            orderBy: { startDate: "desc" },
            take: 1,
            select: {
              class: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  const linkedChildren: AttendanceLinkedChildOption[] = links.map((link) => ({
    id: link.student.id,
    fullName: `${link.student.firstName} ${link.student.lastName}`,
    className: link.student.enrollments[0]?.class.name ?? "—",
  }));

  const requestedId = resolvedSearchParams.studentId?.trim();
  const selectedChildLink =
    links.find((l) => l.student.id === requestedId) ?? links[0];
  const selectedChildId = selectedChildLink?.student.id ?? "";

  const attendancesRaw = selectedChildId
    ? await prisma.attendance.findMany({
        where: {
          schoolId: ctx.school.id,
          targetUserId: selectedChildId,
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
      })
    : [];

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
      role="PARENT"
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialAttendances={initialAttendances}
      linkedChildren={linkedChildren}
      initialSelectedChildId={selectedChildId}
    />
  );
}
