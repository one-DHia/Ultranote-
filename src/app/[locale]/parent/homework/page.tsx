import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import {
  StudentHomeworkClient,
  type HomeworkLinkedChildOption,
} from "@/components/homework/StudentHomeworkClient";
import type { HomeworkItem } from "@/components/homework/TeacherHomeworkClient";

export const dynamic = "force-dynamic";

interface ParentHomeworkPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ studentId?: string }>;
}

export default async function ParentHomeworkPage({
  params,
  searchParams,
}: ParentHomeworkPageProps) {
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
              classId: true,
              class: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  const linkedChildren: HomeworkLinkedChildOption[] = links.map((link) => ({
    id: link.student.id,
    fullName: `${link.student.firstName} ${link.student.lastName}`,
    className: link.student.enrollments[0]?.class.name ?? "—",
  }));

  const requestedId = resolvedSearchParams.studentId?.trim();
  const selectedChildLink =
    links.find((l) => l.student.id === requestedId) ?? links[0];

  const selectedChildId = selectedChildLink?.student.id ?? "";
  const selectedClassId = selectedChildLink?.student.enrollments[0]?.classId;

  const homeworkRaw = selectedClassId
    ? await prisma.homework.findMany({
        where: {
          classSubject: {
            classId: selectedClassId,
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
      role="PARENT"
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialHomework={initialHomework}
      linkedChildren={linkedChildren}
      initialSelectedChildId={selectedChildId}
    />
  );
}
