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

  const [classSubjectsRaw, scheduleSlotsRaw, homeworkCount, activeTermRecord] =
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
      prisma.term.findUnique({
        where: {
          schoolId_academicYear_code: {
            schoolId: ctx.school.id,
            academicYear: ctx.school.academicYear,
            code: ctx.activeTerm,
          },
        },
        select: { id: true },
      }),
    ]);

  const evaluationsCount = activeTermRecord
    ? await prisma.evaluation.count({
        where: {
          termId: activeTermRecord.id,
          classSubject: {
            teacherId: ctx.session.id,
            class: { schoolId: ctx.school.id },
          },
        },
      })
    : 0;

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
      evaluationsCount={evaluationsCount}
    />
  );
}
