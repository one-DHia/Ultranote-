import type { AttendanceStatus, TermCode } from "@prisma/client";
import { prisma } from "@/lib/db";
import { buildStudentTermDossier } from "@/lib/grades/dossier";
import type { TermSummary } from "@/components/layout/AppShell";

export interface DashboardScheduleSlot {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string;
  classSubject: {
    class: { id: string; name: string };
    subject: { id: string; nameFr: string; nameAr: string; nameEn: string };
    teacher: { id: string; firstName: string; lastName: string };
  };
}

export interface DashboardHomeworkItem {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  classSubject: {
    subject: { id: string; nameFr: string; nameAr: string; nameEn: string };
    teacher: { firstName: string; lastName: string };
  };
}

export interface DashboardAttendanceSummary {
  present: number;
  absent: number;
  late: number;
  excused: number;
  total: number;
  recentAbsences: Array<{
    id: string;
    date: string;
    status: AttendanceStatus;
    justificationNote: string | null;
    subject: { nameFr: string; nameAr: string; nameEn: string } | null;
  }>;
}

export interface StudentDashboardSummary {
  termCode: TermCode;
  activeClass: { id: string; name: string; level: string } | null;
  generalAverage: number | null;
  subjectCount: number;
  totalCoefficient: number;
  scheduleSlots: DashboardScheduleSlot[];
  homework: DashboardHomeworkItem[];
  attendance: DashboardAttendanceSummary;
}

export function resolveLatestAccessibleTerm(
  trimesters: TermSummary[],
  fallback: TermCode
): TermCode {
  const open = trimesters.find((t) => t.status === "OPEN");
  if (open) return open.code;
  const closedDesc = [...trimesters]
    .reverse()
    .find((t) => t.status === "CLOSED");
  return closedDesc?.code ?? fallback;
}

export async function loadStudentDashboardSummary(
  schoolId: string,
  academicYear: string,
  studentId: string,
  termCode: TermCode
): Promise<StudentDashboardSummary> {
  const term = await prisma.term.findUnique({
    where: {
      schoolId_academicYear_code: {
        schoolId,
        academicYear,
        code: termCode,
      },
    },
    select: {
      id: true,
      code: true,
      status: true,
      academicYear: true,
    },
  });

  const dossier =
    term && term.status !== "LOCKED"
      ? await buildStudentTermDossier(schoolId, studentId, term)
      : null;

  const activeEnrollment = await prisma.studentEnrollment.findFirst({
    where: {
      studentId,
      isActive: true,
      class: { schoolId },
    },
    orderBy: { startDate: "desc" },
    select: {
      class: {
        select: { id: true, name: true, level: true },
      },
    },
  });

  const activeClass = dossier?.activeClass ?? activeEnrollment?.class ?? null;
  const classId = activeClass?.id ?? null;

  const [slotsRaw, homeworkRaw, attendanceRows] = await Promise.all([
    classId
      ? prisma.scheduleSlot.findMany({
          where: {
            classSubject: {
              classId,
              class: { schoolId },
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
                class: { select: { id: true, name: true } },
                subject: {
                  select: { id: true, nameFr: true, nameAr: true, nameEn: true },
                },
                teacher: {
                  select: { id: true, firstName: true, lastName: true },
                },
              },
            },
          },
        })
      : Promise.resolve([]),
    classId
      ? prisma.homework.findMany({
          where: {
            classSubject: {
              classId,
              class: { schoolId },
            },
          },
          orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
          take: 12,
          select: {
            id: true,
            title: true,
            description: true,
            dueDate: true,
            classSubject: {
              select: {
                subject: {
                  select: { id: true, nameFr: true, nameAr: true, nameEn: true },
                },
                teacher: {
                  select: { firstName: true, lastName: true },
                },
              },
            },
          },
        })
      : Promise.resolve([]),
    prisma.attendance.findMany({
      where: {
        schoolId,
        targetUserId: studentId,
        role: "STUDENT",
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        date: true,
        status: true,
        justificationNote: true,
        scheduleSlot: {
          select: {
            classSubject: {
              select: {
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

  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;
  for (const row of attendanceRows) {
    if (row.status === "PRESENT") present += 1;
    else if (row.status === "ABSENT") absent += 1;
    else if (row.status === "LATE") late += 1;
    else if (row.status === "EXCUSED") excused += 1;
  }

  const recentAbsences = attendanceRows
    .filter((r) => r.status !== "PRESENT")
    .slice(0, 4)
    .map((r) => ({
      id: r.id,
      date: r.date.toISOString(),
      status: r.status,
      justificationNote: r.justificationNote,
      subject: r.scheduleSlot?.classSubject.subject ?? null,
    }));

  const subjects = dossier?.subjects ?? [];
  const totalCoefficient = subjects.reduce((acc, s) => acc + s.coefficient, 0);

  return {
    termCode,
    activeClass,
    generalAverage: dossier?.generalAverage ?? null,
    subjectCount: subjects.length,
    totalCoefficient: Math.round(totalCoefficient * 100) / 100,
    scheduleSlots: slotsRaw,
    homework: homeworkRaw.map((h) => ({
      id: h.id,
      title: h.title,
      description: h.description,
      dueDate: h.dueDate.toISOString(),
      classSubject: h.classSubject,
    })),
    attendance: {
      present,
      absent,
      late,
      excused,
      total: attendanceRows.length,
      recentAbsences,
    },
  };
}
