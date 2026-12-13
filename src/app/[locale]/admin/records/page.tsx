import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import { buildStudentTermDossier } from "@/lib/grades/dossier";
import { AdminRecordsClient } from "@/components/admin/AdminRecordsClient";

export const dynamic = "force-dynamic";

interface AdminRecordsPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ studentId?: string }>;
}

export default async function AdminRecordsPage({
  params,
  searchParams,
}: AdminRecordsPageProps) {
  const { locale } = await params;
  const resolvedSearchParams = await searchParams;
  const ctx = await loadPortalContext(locale, ["ADMIN"]);

  const [studentsRaw, term] = await Promise.all([
    prisma.user.findMany({
      where: {
        schoolId: ctx.school.id,
        role: "STUDENT",
        isActive: true,
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        identifier: true,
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

  const students = studentsRaw.map((stu) => ({
    id: stu.id,
    firstName: stu.firstName,
    lastName: stu.lastName,
    identifier: stu.identifier,
    className: stu.enrollments[0]?.class.name ?? null,
  }));

  const requestedId = resolvedSearchParams.studentId?.trim();
  const initialStudentId =
    students.find((s) => s.id === requestedId)?.id ?? students[0]?.id ?? "";

  const dossier =
    term && initialStudentId
      ? await buildStudentTermDossier(ctx.school.id, initialStudentId, term)
      : null;

  return (
    <AdminRecordsClient
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      students={students}
      initialStudentId={initialStudentId}
      initialDossier={dossier}
    />
  );
}
