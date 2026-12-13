import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import {
  TeacherDashboardClient,
  type TeacherAssignedClassSubject,
  type TeacherScheduleSlotItem,
} from "@/components/dashboards/TeacherDashboardClient";

export const dynamic = "force-dynamic";

interface TeacherDashboardPageProps {
  params: Promise<{ locale: string }>;
}

export default async function TeacherDashboardPage({
  params,
}: TeacherDashboardPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["TEACHER"]);

  const [classSubjectsRaw, scheduleSlotsRaw, homeworkCount, terms] =
    await Promise.all([
      prisma.classSubject.findMany({
        where: {
          teacherId: ctx.session.id,
          class: {
            schoolId: ctx.school.id,
            academicYear: ctx.school.academicYear,
          },
        },
        orderBy: [{ class: { name: "asc" } }, { subject: { nameFr: "asc" } }],
        select: {
          id: true,
          coefficient: true,
          class: {
            select: {
              id: true,
              name: true,
              level: true,
              _count: {
                select: {
                  enrollments: {
                    where: { isActive: true },
                  },
                },
              },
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
      }),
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
            },
          },
        },
      }),
      prisma.homework.count({
        where: {
          classSubject: {
            teacherId: ctx.session.id,
            class: {
              schoolId: ctx.school.id,
              academicYear: ctx.school.academicYear,
            },
          },
        },
      }),
      prisma.term.findMany({
        where: {
          schoolId: ctx.school.id,
          academicYear: ctx.school.academicYear,
        },
        select: { id: true, code: true },
      }),
    ]);

  const evalCountsRaw =
    terms.length > 0
      ? await prisma.evaluation.groupBy({
          by: ["termId"],
          where: {
            termId: { in: terms.map((termRow) => termRow.id) },
            classSubject: {
              teacherId: ctx.session.id,
              class: { schoolId: ctx.school.id },
            },
          },
          _count: { _all: true },
        })
      : [];

  const termCodeById = new Map(terms.map((termRow) => [termRow.id, termRow.code]));
  const evaluationsCountByTerm: Record<"T1" | "T2" | "T3", number> = {
    T1: 0,
    T2: 0,
    T3: 0,
  };
  for (const row of evalCountsRaw) {
    const code = termCodeById.get(row.termId);
    if (code) {
      evaluationsCountByTerm[code] = row._count._all;
    }
  }

  const classSubjects: TeacherAssignedClassSubject[] = classSubjectsRaw.map(
    (cs) => ({
      id: cs.id,
      coefficient: cs.coefficient,
      class: {
        id: cs.class.id,
        name: cs.class.name,
        level: cs.class.level,
        studentCount: cs.class._count.enrollments,
      },
      subject: cs.subject,
    })
  );

  const scheduleSlots: TeacherScheduleSlotItem[] = scheduleSlotsRaw;

  return (
    <TeacherDashboardClient
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      classSubjects={classSubjects}
      scheduleSlots={scheduleSlots}
      homeworkCount={homeworkCount}
      evaluationsCountByTerm={evaluationsCountByTerm}
    />
  );
}
