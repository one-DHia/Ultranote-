import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import { buildStudentTermDossier } from "@/lib/grades/dossier";
import { StudentGradesClient } from "@/components/grades/StudentGradesClient";

export const dynamic = "force-dynamic";

interface StudentGradesPageProps {
  params: Promise<{ locale: string }>;
}

export default async function StudentGradesPage({
  params,
}: StudentGradesPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["STUDENT"]);

  const term = await prisma.term.findUnique({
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
  });

  const dossier = term
    ? await buildStudentTermDossier(ctx.school.id, ctx.session.id, term)
    : null;

  return (
    <StudentGradesClient
      role="STUDENT"
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialDossier={dossier}
    />
  );
}
