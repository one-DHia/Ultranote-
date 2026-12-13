import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import {
  AdminAccountsClient,
  type AdminUserItem,
} from "@/components/admin/AdminAccountsClient";

export const dynamic = "force-dynamic";

interface AdminAccountsPageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminAccountsPage({
  params,
}: AdminAccountsPageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["ADMIN"]);

  const [usersRaw, classes] = await Promise.all([
    prisma.user.findMany({
      where: { schoolId: ctx.school.id },
      orderBy: [{ role: "asc" }, { lastName: "asc" }, { firstName: "asc" }],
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
        enrollments: {
          where: { isActive: true },
          select: {
            id: true,
            classId: true,
            academicYear: true,
            class: {
              select: {
                id: true,
                name: true,
                level: true,
                academicYear: true,
              },
            },
          },
        },
        parentLinks: {
          select: {
            id: true,
            studentId: true,
            student: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                identifier: true,
              },
            },
          },
        },
        studentLinks: {
          select: {
            id: true,
            parentId: true,
            parent: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                identifier: true,
              },
            },
          },
        },
      },
    }),
    prisma.class.findMany({
      where: { schoolId: ctx.school.id },
      orderBy: [{ academicYear: "desc" }, { level: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        level: true,
        academicYear: true,
      },
    }),
  ]);

  const initialUsers: AdminUserItem[] = usersRaw;

  return (
    <AdminAccountsClient
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialUsers={initialUsers}
      classes={classes}
    />
  );
}
