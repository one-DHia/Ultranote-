import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import { StudentHomeworkClient } from "@/components/homework/StudentHomeworkClient";
import type { HomeworkItem } from "@/components/homework/TeacherHomeworkClient";

export const dynamic = "force-dynamic";

interface StudentHomeworkPageProps {
  params: Promise<{ locale: string }>;
}

export default async function StudentHomeworkPage({
  params,
}: StudentHomeworkPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["STUDENT"]);

  const enrollment = await prisma.studentEnrollment.findFirst({
    where: {
      studentId: ctx.session.id,
      isActive: true,
      class: { schoolId: ctx.school.id },
    },
    orderBy: { startDate: "desc" },
    select: {
      classId: true,
      class: { select: { name: true } },
    },
  });

  const homeworkRaw = enrollment
    ? await prisma.homework.findMany({
        where: {
          classSubject: {
            classId: enrollment.classId,
            class: { schoolId: ctx.school.id },
          },
        },
        include: {
          classSubject: {
            select: {
              id: true,
              classId: true,
              subjectId: true,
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
        orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      })
    : [];

  const initialHomework: HomeworkItem[] = homeworkRaw.map((hw) => ({
    id: hw.id,
    classSubjectId: hw.classSubjectId,
    title: hw.title,
    description: hw.description,
    dueDate: hw.dueDate.toISOString(),
    createdAt: hw.createdAt.toISOString(),
    classSubject: hw.classSubject,
  }));

  return (
    <StudentHomeworkClient
      role="STUDENT"
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialHomework={initialHomework}
      classNameBadge={enrollment?.class.name ?? null}
    />
  );
}
