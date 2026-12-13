import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";

const justifyAttendanceSchema = z.object({
  justificationNote: z.string().trim().min(1).max(1000),
});

interface JustifyRouteContext {
  params: Promise<{ id: string }>;
}

const ATTENDANCE_INCLUDE = {
  targetUser: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      identifier: true,
      role: true,
    },
  },
  recordedBy: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      identifier: true,
      role: true,
    },
  },
  justifiedBy: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      identifier: true,
      adminType: true,
    },
  },
  scheduleSlot: {
    select: {
      id: true,
      dayOfWeek: true,
      startTime: true,
      endTime: true,
      room: true,
      classSubject: {
        select: {
          id: true,
          classId: true,
          teacherId: true,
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
  },
} as const;

export async function PATCH(req: Request, context: JustifyRouteContext) {
  try {
    // STRICT: Only ADMIN with adminType === "VIE_SCOLAIRE" may justify absences.
    const session = await requireSession(req, ["ADMIN"], {
      adminTypes: ["VIE_SCOLAIRE"],
    });
    const { id } = await context.params;
    const body = await parseJsonBodyNoUploads(req, justifyAttendanceSchema);

    const existing = await prisma.attendance.findUnique({
      where: { id },
      select: {
        id: true,
        schoolId: true,
        targetUserId: true,
        role: true,
        status: true,
        date: true,
        scheduleSlotId: true,
      },
    });

    if (!existing) {
      throw new ApiError(404, "NOT_FOUND", "Attendance record not found");
    }

    if (existing.schoolId !== session.schoolId) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Cannot justify attendance records outside your school"
      );
    }

    if (existing.status === "PRESENT") {
      throw new ApiError(
        409,
        "CANNOT_JUSTIFY_PRESENT",
        "Cannot justify an attendance record marked as PRESENT"
      );
    }

    const attendance = await prisma.$transaction(async (tx) => {
      const justifiedAt = new Date();
      const updated = await tx.attendance.update({
        where: { id: existing.id },
        data: {
          status: "EXCUSED",
          justificationNote: body.justificationNote,
          justifiedById: session.id,
          justifiedAt,
        },
        include: ATTENDANCE_INCLUDE,
      });

      const recipientIds = new Set<string>([existing.targetUserId]);

      if (existing.role === "STUDENT") {
        const parentLinks = await tx.parentStudent.findMany({
          where: {
            studentId: existing.targetUserId,
            parent: {
              schoolId: session.schoolId,
              isActive: true,
            },
          },
          select: { parentId: true },
        });
        for (const link of parentLinks) {
          recipientIds.add(link.parentId);
        }
      }

      const payload = {
        attendanceId: updated.id,
        targetUserId: updated.targetUserId,
        role: updated.role,
        date: updated.date.toISOString(),
        scheduleSlotId: updated.scheduleSlotId,
        justificationNote: body.justificationNote,
        justifiedById: session.id,
      };

      await tx.notification.createMany({
        data: [...recipientIds].map((targetUserId) => ({
          schoolId: session.schoolId,
          targetUserId,
          eventType: "ABSENCE_JUSTIFIED",
          titleKey: "notifications.absenceJustified",
          payload,
        })),
      });

      return updated;
    });

    return NextResponse.json({ attendance }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}
