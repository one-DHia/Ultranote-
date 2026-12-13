import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import {
  loadStudentDashboardSummary,
  resolveLatestAccessibleTerm,
} from "@/lib/dashboards/student-summary";
import {
  StudentParentDashboardClient,
  type DashboardLinkedChildOption,
} from "@/components/dashboards/StudentParentDashboardClient";

export const dynamic = "force-dynamic";

interface ParentDashboardPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ studentId?: string }>;
}

export default async function ParentDashboardPage({
  params,
  searchParams,
}: ParentDashboardPageProps) {
  const { locale } = await params;
  const resolvedSearchParams = await searchParams;
  const ctx = await loadPortalContext(locale, ["PARENT"]);
  const targetTerm = resolveLatestAccessibleTerm(ctx.trimesters, ctx.activeTerm);

  const links = await prisma.parentStudent.findMany({
    where: {
      parentId: ctx.session.id,
      student: {
        schoolId: ctx.school.id,
        role: "STUDENT",
        isActive: true,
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
  });

  const linkedChildren: DashboardLinkedChildOption[] = links.map((link) => ({
    id: link.student.id,
    fullName: `${link.student.firstName} ${link.student.lastName}`,
    className: link.student.enrollments[0]?.class.name ?? "—",
  }));

  const requestedId = resolvedSearchParams.studentId?.trim();
  const selectedChildLink =
    links.find((l) => l.student.id === requestedId) ?? links[0];
  const selectedChildId = selectedChildLink?.student.id ?? "";

  const summary = selectedChildId
    ? await loadStudentDashboardSummary(
        ctx.school.id,
        ctx.school.academicYear,
        selectedChildId,
        targetTerm
      )
    : {
        termCode: targetTerm,
        activeClass: null,
        generalAverage: null,
        subjectCount: 0,
        totalCoefficient: 0,
        scheduleSlots: [],
        homework: [],
        attendance: {
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
          total: 0,
          recentAbsences: [],
        },
      };

  return (
    <StudentParentDashboardClient
      role="PARENT"
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={targetTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialSummary={summary}
      linkedChildren={linkedChildren}
      initialSelectedChildId={selectedChildId}
    />
  );
}
