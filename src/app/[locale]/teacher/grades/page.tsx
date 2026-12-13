import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import { TeacherGradesClient } from "@/components/grades/TeacherGradesClient";

export const dynamic = "force-dynamic";

interface TeacherGradesPageProps {
  params: Promise<{ locale: string }>;
}

export default async function TeacherGradesPage({
  params,
}: TeacherGradesPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["TEACHER"]);

  const activeTermRecord = await prisma.term.findUnique({
    where: {
      schoolId_academicYear_code: {
        schoolId: ctx.school.id,
        academicYear: ctx.school.academicYear,
        code: ctx.activeTerm,
      },
    },
    select: {
      id: true,
      code: true,
      status: true,
    },
  });

  const classSubjects = await prisma.classSubject.findMany({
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
  });

  const firstClassSubject = classSubjects[0];

  const [evaluations, enrollments] = await Promise.all([
    activeTermRecord && firstClassSubject
      ? prisma.evaluation.findMany({
          where: {
            termId: activeTermRecord.id,
            classSubjectId: firstClassSubject.id,
          },
          include: {
            term: {
              select: {
                id: true,
                code: true,
                status: true,
              },
            },
          },
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        })
      : Promise.resolve([]),
    firstClassSubject
      ? prisma.studentEnrollment.findMany({
          where: {
            classId: firstClassSubject.classId,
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
  ]);

  const evalIds = evaluations.map((ev) => ev.id);
  const grades =
    evalIds.length > 0
      ? await prisma.grade.findMany({
          where: {
            evaluationId: { in: evalIds },
          },
          select: {
            id: true,
            evaluationId: true,
            studentId: true,
            score: true,
            isAbsent: true,
            comment: true,
          },
        })
      : [];

  return (
    <TeacherGradesClient
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      classSubjects={classSubjects}
      initialEvaluations={evaluations.map((ev) => ({
        id: ev.id,
        classSubjectId: ev.classSubjectId,
        title: ev.title,
        type: ev.type,
        coefficient: ev.coefficient,
        maxScore: ev.maxScore,
        date: ev.date.toISOString(),
        term: ev.term,
      }))}
      initialStudents={enrollments.map((e) => e.student)}
      initialGrades={grades}
    />
  );
}
