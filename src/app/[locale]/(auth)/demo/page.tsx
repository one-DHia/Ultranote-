import { normalizeLocale } from "@/lib/auth/session";
import { DemoClient } from "@/components/auth/DemoClient";
import type { Locale } from "@/i18n/request";

export const dynamic = "force-dynamic";

interface DemoPageProps {
  params: Promise<{ locale: string }>;
}

export default async function DemoPage({ params }: DemoPageProps) {
  const { locale } = await params;
  const typedLocale = normalizeLocale(locale) as Locale;

  return <DemoClient locale={typedLocale} />;
}
