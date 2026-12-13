import { loadPortalContext } from "@/lib/auth/server-context";
import {
  loadStudentDashboardSummary,
  resolveLatestAccessibleTerm,
} from "@/lib/dashboards/student-summary";
import { StudentParentDashboardClient } from "@/components/dashboards/StudentParentDashboardClient";

export const dynamic = "force-dynamic";

interface StudentDashboardPageProps {
  params: Promise<{ locale: string }>;
}

export default async function StudentDashboardPage({
  params,
}: StudentDashboardPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["STUDENT"]);
  const targetTerm = resolveLatestAccessibleTerm(ctx.trimesters, ctx.activeTerm);

  const summary = await loadStudentDashboardSummary(
    ctx.school.id,
    ctx.school.academicYear,
    ctx.session.id,
    targetTerm
  );

  return (
    <StudentParentDashboardClient
      role="STUDENT"
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={targetTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialSummary={summary}
    />
  );
}
