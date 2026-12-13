import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import { buildStudentTermDossier } from "@/lib/grades/dossier";
import {
  StudentGradesClient,
  type GradeLinkedChildOption,
} from "@/components/grades/StudentGradesClient";

export const dynamic = "force-dynamic";

interface ParentGradesPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ studentId?: string }>;
}

export default async function ParentGradesPage({
  params,
  searchParams,
}: ParentGradesPageProps) {
  const { locale } = await params;
  const resolvedSearchParams = await searchParams;
  const ctx = await loadPortalContext(locale, ["PARENT"]);

  const [links, term] = await Promise.all([
    prisma.parentStudent.findMany({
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
                class: {
                  select: { name: true },
                },
              },
            },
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
      select: {
        id: true,
        code: true,
        status: true,
        academicYear: true,
      },
    }),
  ]);

  const linkedChildren: GradeLinkedChildOption[] = links.map((link) => ({
    id: link.student.id,
    fullName: `${link.student.firstName} ${link.student.lastName}`,
    className: link.student.enrollments[0]?.class.name ?? "—",
  }));

  const requestedId = resolvedSearchParams.studentId?.trim();
  const selectedChildLink =
    links.find((l) => l.student.id === requestedId) ?? links[0];
  const selectedChildId = selectedChildLink?.student.id ?? "";

  const dossier =
    term && selectedChildId
      ? await buildStudentTermDossier(ctx.school.id, selectedChildId, term)
      : null;

  return (
    <StudentGradesClient
      role="PARENT"
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialDossier={dossier}
      linkedChildren={linkedChildren}
      initialSelectedChildId={selectedChildId}
    />
  );
}
