import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import { AdminClassesClient } from "@/components/admin/AdminClassesClient";

export const dynamic = "force-dynamic";

interface AdminClassesPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminClassesPage({
  params,
}: AdminClassesPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["ADMIN"]);

  const [classes, subjects, teachers] = await Promise.all([
    prisma.class.findMany({
      where: { schoolId: ctx.school.id },
      orderBy: [{ academicYear: "desc" }, { level: "asc" }, { name: "asc" }],
      include: {
        _count: {
          select: {
            enrollments: {
              where: { isActive: true },
            },
          },
        },
        classSubjects: {
          include: {
            subject: true,
            teacher: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                identifier: true,
              },
            },
          },
          orderBy: {
            subject: { nameFr: "asc" },
          },
        },
      },
    }),
    prisma.subject.findMany({
      where: { schoolId: ctx.school.id },
      orderBy: { nameFr: "asc" },
    }),
    prisma.user.findMany({
      where: {
        schoolId: ctx.school.id,
        role: "TEACHER",
        isActive: true,
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        identifier: true,
      },
    }),
  ]);

  return (
    <AdminClassesClient
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialClasses={classes}
      initialSubjects={subjects}
      teachers={teachers}
    />
  );
}
