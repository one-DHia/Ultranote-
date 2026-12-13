import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import { PortalScheduleClient } from "@/components/schedule/PortalScheduleClient";

export const dynamic = "force-dynamic";

interface StudentSchedulePageProps {
  params: Promise<{ locale: string }>;
}

export default async function StudentSchedulePage({
  params,
}: StudentSchedulePageProps) {
  const { locale } = await params;
  const ctx = await loadPortalContext(locale, ["STUDENT"]);

  const enrollment = await prisma.studentEnrollment.findFirst({
    where: {
      studentId: ctx.session.id,
      isActive: true,
      class: { schoolId: ctx.school.id },
    },
    orderBy: { startDate: "desc" },
    select: {
      classId: true,
      class: {
        select: { name: true },
      },
    },
  });

  const slots = enrollment
    ? await prisma.scheduleSlot.findMany({
        where: {
          classSubject: {
            classId: enrollment.classId,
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
      })
    : [];

  return (
    <PortalScheduleClient
      role="STUDENT"
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialSlots={slots}
      classNameBadge={enrollment?.class.name ?? null}
    />
  );
}
