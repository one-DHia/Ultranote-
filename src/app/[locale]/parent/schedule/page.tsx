import { prisma } from "@/lib/db";
import { loadPortalContext } from "@/lib/auth/server-context";
import {
  PortalScheduleClient,
  type LinkedChildOption,
} from "@/components/schedule/PortalScheduleClient";

export const dynamic = "force-dynamic";

interface ParentSchedulePageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ studentId?: string }>;
}

export default async function ParentSchedulePage({
  params,
  searchParams,
}: ParentSchedulePageProps) {
  const { locale } = await params;
  const resolvedSearchParams = await searchParams;
  const ctx = await loadPortalContext(locale, ["PARENT"]);

  const links = await prisma.parentStudent.findMany({
    where: {
      parentId: ctx.session.id,
      student: {
        schoolId: ctx.school.id,
        role: "STUDENT",
      },
    },
    orderBy: [
      { createdAt: "asc" },
      { student: { firstName: "asc" } },
      { studentId: "asc" },
    ],
    select: {
      student: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          enrollments: {
            where: {
              isActive: true,
              class: { schoolId: ctx.school.id },
            },
            orderBy: { startDate: "desc" },
            take: 1,
            select: {
              classId: true,
              class: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      },
    },
  });

  const linkedChildren: LinkedChildOption[] = links.map((link) => ({
    id: link.student.id,
    fullName: `${link.student.firstName} ${link.student.lastName}`,
    className: link.student.enrollments[0]?.class.name ?? "—",
  }));

  const requestedId = resolvedSearchParams.studentId?.trim();
  const selectedChildLink =
    links.find((l) => l.student.id === requestedId) ?? links[0];

  const selectedChildId = selectedChildLink?.student.id ?? "";
  const selectedClassId = selectedChildLink?.student.enrollments[0]?.classId;

  const slots = selectedClassId
    ? await prisma.scheduleSlot.findMany({
        where: {
          classSubject: {
            classId: selectedClassId,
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
      role="PARENT"
      locale={ctx.locale}
      sessionUser={ctx.session}
      schoolName={ctx.school.name}
      schoolYear={ctx.school.academicYear}
      trimesters={ctx.trimesters}
      activeTerm={ctx.activeTerm}
      unreadMailCount={ctx.unreadMailCount}
      notifications={ctx.notifications}
      initialSlots={slots}
      linkedChildren={linkedChildren}
      initialSelectedChildId={selectedChildId}
    />
  );
}
