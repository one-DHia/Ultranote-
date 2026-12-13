import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import { AdminScheduleClient } from "@/components/schedule/AdminScheduleClient";

export const dynamic = "force-dynamic";

interface AdminSchedulePageProps {
  params: Promise<{ locale: string }>;
}

export default async function AdminSchedulePage({
  params,
}: AdminSchedulePageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["ADMIN"]);

  const [slots, classSubjects, classes, teachers] = await Promise.all([
    prisma.scheduleSlot.findMany({
      where: {
        classSubject: {
          class: { schoolId: ctx.school.id },
        },
      },
      include: {
        classSubject: {
          select: {
            id: true,
            classId: true,
            subjectId: true,
            teacherId: true,
            coefficient: true,
            class: {
              select: {
                id: true,
                name: true,
                level: true,
                academicYear: true,
              },
            },
            subject: {
              select: {
                id: true,
                nameFr: true,
                nameAr: true,
                nameEn: true,
              },
            },
            teacher: {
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
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    }),
    prisma.classSubject.findMany({
      where: {
        class: { schoolId: ctx.school.id },
      },
      select: {
        id: true,
        classId: true,
        teacherId: true,
        class: {
          select: {
            id: true,
            name: true,
            academicYear: true,
          },
        },
        subject: {
          select: {
            id: true,
            nameFr: true,
            nameAr: true,
            nameEn: true,
          },
        },
        teacher: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: [{ class: { name: "asc" } }, { subject: { nameFr: "asc" } }],
    }),
    prisma.class.findMany({
      where: { schoolId: ctx.school.id },
      orderBy: [{ academicYear: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        academicYear: true,
      },
    }),
    prisma.user.findMany({
      where: {
        schoolId: ctx.school.id,
        role: "TEACHER",
        isActive: true,
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
      },
    }),
  ]);

  return (
    <AdminScheduleClient
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialSlots={slots}
      classSubjects={classSubjects}
      classes={classes.map((c) => ({
        id: c.id,
        label: `${c.name} (${c.academicYear})`,
      }))}
      teachers={teachers.map((teacher) => ({
        id: teacher.id,
        label: `${teacher.firstName} ${teacher.lastName}`,
      }))}
    />
  );
}
