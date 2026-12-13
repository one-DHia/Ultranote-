import { getTranslations } from "next-intl/server";
import { AppShell } from "@/components/layout/AppShell";
import type { Locale } from "@/i18n/request";

export const dynamic = "force-dynamic";

interface LocaleHomePageProps {
  params: Promise<{ locale: string }>;
}

export default async function LocaleHomePage({ params }: LocaleHomePageProps) {
  const { locale } = await params;
  const t = await getTranslations("placeholders");

  return (
    <AppShell
      role="STUDENT"
      locale={locale as Locale}
      schoolName="Ultranote"
      schoolYear="2026-2027"
      user={{
        id: "preview",
        fullName: "Ultranote",
        identifier: "ultranote.stu@ultranote.com",
        initials: "UN",
      }}
      pageTitle={t("welcomeTitle")}
      contextBadge={t("portalReady")}
      trimesters={[
        { code: "T1", status: "OPEN" },
        { code: "T2", status: "LOCKED" },
        { code: "T3", status: "LOCKED" },
      ]}
      activeTerm="T1"
      unreadMailCount={0}
      notifications={[]}
    >
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-headline-md text-on-surface">
          {t("welcomeTitle")}
        </h2>
        <p className="font-body text-body-md text-on-surface-variant">
          {t("welcomeDescription")}
        </p>
      </section>
    </AppShell>
  );
}
