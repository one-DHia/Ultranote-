import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSession, normalizeLocale } from "@/lib/auth/session";
import { LoginClient } from "@/components/auth/LoginClient";
import type { Locale } from "@/i18n/request";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  params: Promise<{ locale: string }>;
}

function getRolePortalPath(role: string): string {
  switch (role) {
    case "ADMIN":
      return "/admin/accounts";
    case "TEACHER":
      return "/teacher";
    case "PARENT":
      return "/parent";
    default:
      return "/student";
  }
}

export default async function LoginPage({ params }: LoginPageProps) {
  const { locale } = await params;
  const typedLocale = normalizeLocale(locale) as Locale;
  const session = await getSession();

  let verifiedSession = null;
  if (session) {
    const dbUser = await prisma.user.findUnique({
      where: { id: session.id },
      select: {
        id: true,
        schoolId: true,
        role: true,
        adminType: true,
        identifier: true,
        firstName: true,
        lastName: true,
        locale: true,
        mustChangePassword: true,
        isActive: true,
      },
    });
    if (dbUser && dbUser.isActive) {
      if (!dbUser.mustChangePassword) {
        redirect(`/${typedLocale}${getRolePortalPath(dbUser.role)}`);
      }
      verifiedSession = {
        ...dbUser,
        locale: normalizeLocale(dbUser.locale),
      };
    }
  }

  return <LoginClient locale={typedLocale} initialUser={verifiedSession} />;
}
