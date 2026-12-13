import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSession, normalizeLocale } from "@/lib/auth/session";
import { LandingClient } from "@/components/landing/LandingClient";
import type { Locale } from "@/i18n/request";

export const dynamic = "force-dynamic";

interface LocaleHomePageProps {
  params: Promise<{ locale: string }>;
}

function getRolePortalPath(role: string): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "TEACHER":
      return "/teacher";
    case "PARENT":
      return "/parent";
    default:
      return "/student";
  }
}

export default async function LocaleHomePage({ params }: LocaleHomePageProps) {
  const { locale } = await params;
  const typedLocale = normalizeLocale(locale) as Locale;
  const session = await getSession();

  if (session) {
    const dbUser = await prisma.user.findUnique({
      where: { id: session.id },
      select: { id: true, role: true, isActive: true },
    });
    if (dbUser && dbUser.isActive) {
      redirect(`/${typedLocale}${getRolePortalPath(dbUser.role)}`);
    }
  }

  return <LandingClient locale={typedLocale} />;
}
