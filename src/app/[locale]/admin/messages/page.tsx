import { loadPortalContext } from "@/lib/auth/server-context";
import { loadInboxPayload } from "@/lib/messaging/loader";
import { InboxView } from "@/components/messaging/InboxView";

export const dynamic = "force-dynamic";

interface AdminMessagesPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminMessagesPage({
  params,
}: AdminMessagesPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["ADMIN"]);
  const payload = await loadInboxPayload(ctx.session);

  return (
    <InboxView
      role="ADMIN"
      adminType={ctx.session.adminType}
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      notifications={ctx.notifications}
      initialPayload={payload}
    />
  );
}
