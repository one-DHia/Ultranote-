import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSession, normalizeLocale } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

interface LocaleHomePageProps {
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

export default async function LocaleHomePage({ params }: LocaleHomePageProps) {
  const { locale } = await params;
  const typedLocale = normalizeLocale(locale);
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

  redirect(`/${typedLocale}/login`);
}
