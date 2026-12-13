import { loadPortalContext } from "@/lib/auth/server-context";
import { loadInboxPayload } from "@/lib/messaging/loader";
import { InboxView } from "@/components/messaging/InboxView";

export const dynamic = "force-dynamic";

interface StudentMessagesPageProps {
  params: Promise<{ locale: string }>;
}

export default async function StudentMessagesPage({
  params,
}: StudentMessagesPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["STUDENT"]);
  const payload = await loadInboxPayload(ctx.session);

  return (
    <InboxView
      role="STUDENT"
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
