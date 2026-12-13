import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import { PortalScheduleClient } from "@/components/schedule/PortalScheduleClient";

export const dynamic = "force-dynamic";

interface TeacherSchedulePageProps {
  params: Promise<{ locale: string }>;
}

export default async function TeacherSchedulePage({
  params,
}: TeacherSchedulePageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["TEACHER"]);

  const slots = await prisma.scheduleSlot.findMany({
    where: {
      classSubject: {
        teacherId: ctx.session.id,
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
  });

  return (
    <PortalScheduleClient
      role="TEACHER"
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialSlots={slots}
    />
  );
}
