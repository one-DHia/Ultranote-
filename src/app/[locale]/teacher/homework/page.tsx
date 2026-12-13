import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import {
  TeacherHomeworkClient,
  type HomeworkItem,
} from "@/components/homework/TeacherHomeworkClient";

export const dynamic = "force-dynamic";

interface TeacherHomeworkPageProps {
  params: Promise<{ locale: string }>;
}

export default async function TeacherHomeworkPage({
  params,
}: TeacherHomeworkPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["TEACHER"]);

  const [classSubjects, homeworkRaw] = await Promise.all([
    prisma.classSubject.findMany({
      where: {
        teacherId: ctx.session.id,
        class: {
          schoolId: ctx.school.id,
          academicYear: ctx.school.academicYear,
        },
      },
      orderBy: [{ class: { name: "asc" } }, { subject: { nameFr: "asc" } }],
      include: {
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
    }),
    prisma.homework.findMany({
      where: {
        classSubject: {
          teacherId: ctx.session.id,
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
    }),
  ]);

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
    <TeacherHomeworkClient
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      classSubjects={classSubjects}
      initialHomework={initialHomework}
    />
  );
}
