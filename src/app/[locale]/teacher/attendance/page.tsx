import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import {
  TeacherAttendanceClient,
  type RollCallStudentItem,
  type TeacherSlotOption,
} from "@/components/attendance/TeacherAttendanceClient";
import type { AttendanceRecordItem } from "@/components/attendance/StudentAbsencesClient";

export const dynamic = "force-dynamic";

interface TeacherAttendancePageProps {
  params: Promise<{ locale: string }>;
}

export default async function TeacherAttendancePage({
  params,
}: TeacherAttendancePageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["TEACHER"]);

  const todayUtc = new Date();
  const initialDate = todayUtc.toISOString().slice(0, 10);
  const normalizedToday = new Date(
    Date.UTC(
      todayUtc.getUTCFullYear(),
      todayUtc.getUTCMonth(),
      todayUtc.getUTCDate(),
      0,
      0,
      0,
      0
    )
  );

  const [slotsRaw, teacherAbsencesRaw] = await Promise.all([
    prisma.scheduleSlot.findMany({
      where: {
        classSubject: {
          teacherId: ctx.session.id,
          class: {
            schoolId: ctx.school.id,
            academicYear: ctx.school.academicYear,
          },
        },
      },
      include: {
        classSubject: {
          select: {
            id: true,
            classId: true,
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
          },
        },
      },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    }),
    prisma.attendance.findMany({
      where: {
        schoolId: ctx.school.id,
        targetUserId: ctx.session.id,
        role: "TEACHER",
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

  const classIds = [...new Set(slotsRaw.map((s) => s.classSubject.classId))];

  const [enrollments, firstSlotAttendancesRaw] = await Promise.all([
    classIds.length > 0
      ? prisma.studentEnrollment.findMany({
          where: {
            classId: { in: classIds },
            academicYear: ctx.school.academicYear,
            isActive: true,
            student: {
              schoolId: ctx.school.id,
              role: "STUDENT",
              isActive: true,
            },
          },
          orderBy: [
            { student: { lastName: "asc" } },
            { student: { firstName: "asc" } },
          ],
          select: {
            classId: true,
            student: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                identifier: true,
              },
            },
          },
        })
      : Promise.resolve([]),
    slotsRaw[0]
      ? prisma.attendance.findMany({
          where: {
            schoolId: ctx.school.id,
            scheduleSlotId: slotsRaw[0].id,
            date: normalizedToday,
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
        })
      : Promise.resolve([]),
  ]);

  const studentsByClassId: Record<string, RollCallStudentItem[]> = {};
  for (const enr of enrollments) {
    if (!studentsByClassId[enr.classId]) {
      studentsByClassId[enr.classId] = [];
    }
    studentsByClassId[enr.classId].push(enr.student);
  }

  const slots: TeacherSlotOption[] = slotsRaw.map((slot) => ({
    id: slot.id,
    dayOfWeek: slot.dayOfWeek,
    startTime: slot.startTime,
    endTime: slot.endTime,
    room: slot.room,
    classSubject: slot.classSubject,
  }));

  const mapRecord = (row: (typeof teacherAbsencesRaw)[number]): AttendanceRecordItem => ({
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
  });

  return (
    <TeacherAttendanceClient
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      slots={slots}
      studentsByClassId={studentsByClassId}
      initialDate={initialDate}
      initialSlotAttendances={firstSlotAttendancesRaw.map(mapRecord)}
      teacherAbsences={teacherAbsencesRaw.map(mapRecord)}
    />
  );
}
