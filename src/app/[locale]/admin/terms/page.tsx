import type { TermCode } from "@prisma/client";
import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import {
  AdminTermsClient,
  type AdminTermRecord,
} from "@/components/admin/AdminTermsClient";

export const dynamic = "force-dynamic";

interface AdminTermsPageProps {
  params: Promise<{ locale: string }>;
}

const TERM_ORDER: Record<TermCode, number> = {
  T1: 1,
  T2: 2,
  T3: 3,
};

export default async function AdminTermsPage({ params }: AdminTermsPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["ADMIN"]);

  const terms = await prisma.term.findMany({
    where: {
      schoolId: ctx.school.id,
      academicYear: ctx.school.academicYear,
    },
  });

  const sortedTerms: AdminTermRecord[] = [...terms]
    .sort((a, b) => TERM_ORDER[a.code] - TERM_ORDER[b.code])
    .map((term) => ({
      id: term.id,
      code: term.code,
      status: term.status,
      academicYear: term.academicYear,
      openedAt: term.openedAt ? term.openedAt.toISOString() : null,
      closedAt: term.closedAt ? term.closedAt.toISOString() : null,
    }));

  return (
    <AdminTermsClient
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      initialTerms={sortedTerms}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
    />
  );
}
