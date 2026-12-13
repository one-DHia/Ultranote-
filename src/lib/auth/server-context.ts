import { redirect } from "next/navigation";
import type { AdminType, Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSession, normalizeLocale, type SessionUser } from "@/lib/auth/session";
import { getReadableClassIdsForUser } from "@/lib/messaging/policy";
import type { AppShellNotification, TermSummary } from "@/components/layout/AppShell";
import type { Locale } from "@/i18n/request";

export interface PortalServerContext {
  session: SessionUser;
  locale: Locale;
  school: {
    id: string;
    name: string;
    academicYear: string;
  };
  trimesters: TermSummary[];
  activeTerm: "T1" | "T2" | "T3";
  unreadMailCount: number;
  notifications: AppShellNotification[];
}

function getRolePortalPath(role: Role): string {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "TEACHER":
      return "/teacher";
    case "PARENT":
      return "/parent";
    case "STUDENT":
      return "/student";
  }
}

export async function loadPortalContext(
  localeParam: string,
  allowedRoles?: Role[],
  options?: { adminTypes?: AdminType[] }
): Promise<PortalServerContext> {
  const locale = normalizeLocale(localeParam);
  const tokenSession = await getSession();

  if (!tokenSession) {
    redirect(`/${locale}/login`);
  }

  // Round-trip 1: fetch user + school + active terms + recent notifications in parallel
  const [dbUser, notificationsRaw, readableClassIds] = await Promise.all([
    prisma.user.findUnique({
      where: { id: tokenSession.id },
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
        school: {
          select: {
            id: true,
            name: true,
            academicYear: true,
            terms: {
              orderBy: { code: "asc" },
              select: { code: true, status: true, academicYear: true },
            },
          },
        },
      },
    }),
    prisma.notification.findMany({
      where: {
        schoolId: tokenSession.schoolId,
        targetUserId: tokenSession.id,
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        titleKey: true,
        payload: true,
        readAt: true,
        createdAt: true,
      },
    }),
    getReadableClassIdsForUser({
      id: tokenSession.id,
      schoolId: tokenSession.schoolId,
      role: tokenSession.role,
    }),
  ]);

  if (!dbUser || !dbUser.isActive || !dbUser.school) {
    redirect(`/${locale}/login`);
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(dbUser.role)) {
    redirect(`/${locale}${getRolePortalPath(dbUser.role)}`);
  }

  if (
    options?.adminTypes &&
    options.adminTypes.length > 0 &&
    (dbUser.role !== "ADMIN" ||
      !dbUser.adminType ||
      !options.adminTypes.includes(dbUser.adminType))
  ) {
    redirect(`/${locale}${getRolePortalPath(dbUser.role)}`);
  }

  const school = {
    id: dbUser.school.id,
    name: dbUser.school.name,
    academicYear: dbUser.school.academicYear,
  };

  // Round-trip 2: single unread mail count
  const unreadMailCount = await prisma.message.count({
    where: {
      schoolId: school.id,
      OR: [
        {
          recipientId: dbUser.id,
          readAt: null,
        },
        ...(readableClassIds.length > 0
          ? [
              {
                classId: { in: readableClassIds },
                senderId: { not: dbUser.id },
                reads: {
                  none: {
                    userId: dbUser.id,
                  },
                },
              },
            ]
          : []),
      ],
    },
  });

  const termsForYear = dbUser.school.terms.filter(
    (t) => t.academicYear === school.academicYear
  );
  const termMap = new Map(termsForYear.map((t) => [t.code, t.status]));
  const trimesters: TermSummary[] = (["T1", "T2", "T3"] as const).map((code) => ({
    code,
    status: termMap.get(code) ?? (code === "T1" ? "OPEN" : "LOCKED"),
  }));

  const openTerm = trimesters.find((t) => t.status === "OPEN");
  const activeTerm = openTerm?.code ?? "T1";

  const notifications: AppShellNotification[] = notificationsRaw.map((n) => ({
    id: n.id,
    titleKey: n.titleKey,
    payload:
      typeof n.payload === "object" && n.payload !== null && !Array.isArray(n.payload)
        ? (n.payload as Record<string, unknown>)
        : {},
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  }));

  return {
    session: {
      id: dbUser.id,
      schoolId: dbUser.schoolId,
      role: dbUser.role,
      adminType: dbUser.adminType,
      identifier: dbUser.identifier,
      firstName: dbUser.firstName,
      lastName: dbUser.lastName,
      locale: normalizeLocale(dbUser.locale),
      mustChangePassword: dbUser.mustChangePassword,
    },
    locale,
    school,
    trimesters,
    activeTerm,
    unreadMailCount,
    notifications,
  };
}
