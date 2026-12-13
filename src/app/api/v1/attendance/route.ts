import { NextResponse } from "next/server";
import { z } from "zod";
import type { AttendanceRole, AttendanceStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads, withP2002Retry } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";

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

const attendanceStatusSchema = z.enum(["PRESENT", "ABSENT", "LATE", "EXCUSED"]);
const attendanceRoleSchema = z.enum(["STUDENT", "TEACHER"]);

const batchAttendanceSchema = z.object({
  scheduleSlotId: z.string().trim().min(1),
  date: z.string().trim().min(1),
  role: attendanceRoleSchema.optional(),
  entries: z
    .array(
      z.object({
        targetUserId: z.string().trim().min(1),
        status: attendanceStatusSchema,
      })
    )
    .min(1),
});

const singleAttendanceSchema = z.object({
  targetUserId: z.string().trim().min(1),
  role: attendanceRoleSchema.optional(),
  scheduleSlotId: z.string().trim().min(1).nullable().optional(),
  date: z.string().trim().min(1),
  status: attendanceStatusSchema,
});

const createAttendanceSchema = z.union([
  batchAttendanceSchema,
  singleAttendanceSchema,
]);

function normalizeUtcDateMidnight(raw: string): Date {
  const trimmed = raw.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const dt = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    if (
      dt.getUTCFullYear() !== year ||
      dt.getUTCMonth() !== month - 1 ||
      dt.getUTCDate() !== day
    ) {
      throw new ApiError(400, "VALIDATION_ERROR", "Invalid attendance date");
    }
    return dt;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid attendance date");
  }
  return new Date(
    Date.UTC(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth(),
      parsed.getUTCDate(),
      0,
      0,
      0,
      0
    )
  );
}

export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const url = new URL(req.url);

    const studentIdParam = url.searchParams.get("studentId")?.trim() || undefined;
    const roleParamRaw = url.searchParams.get("role")?.trim() || undefined;
    const statusParamRaw = url.searchParams.get("status")?.trim() || undefined;
    const classIdParam = url.searchParams.get("classId")?.trim() || undefined;
    const dateParamRaw = url.searchParams.get("date")?.trim() || undefined;
    const scheduleSlotIdParam =
      url.searchParams.get("scheduleSlotId")?.trim() || undefined;
    const targetUserIdParam =
      url.searchParams.get("targetUserId")?.trim() || undefined;

    let roleFilter: AttendanceRole | undefined;
    if (roleParamRaw) {
      const parsed = attendanceRoleSchema.safeParse(roleParamRaw);
      if (!parsed.success) {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "Query parameter 'role' must be STUDENT or TEACHER"
        );
      }
      roleFilter = parsed.data;
    }

    let statusFilter: AttendanceStatus | undefined;
    if (statusParamRaw) {
      const parsed = attendanceStatusSchema.safeParse(statusParamRaw);
      if (!parsed.success) {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "Query parameter 'status' must be PRESENT, ABSENT, LATE, or EXCUSED"
        );
      }
      statusFilter = parsed.data;
    }

    const dateFilter = dateParamRaw
      ? normalizeUtcDateMidnight(dateParamRaw)
      : undefined;

    if (session.role === "STUDENT") {
      if (studentIdParam && studentIdParam !== session.id) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Students can only access their own attendance records"
        );
      }

      const attendances = await prisma.attendance.findMany({
        where: {
          schoolId: session.schoolId,
          targetUserId: session.id,
          role: "STUDENT",
          ...(dateFilter ? { date: dateFilter } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(scheduleSlotIdParam ? { scheduleSlotId: scheduleSlotIdParam } : {}),
        },
        include: ATTENDANCE_INCLUDE,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      });

      return NextResponse.json({ attendances }, { status: 200 });
    }

    if (session.role === "PARENT") {
      const links = await prisma.parentStudent.findMany({
        where: {
          parentId: session.id,
          student: {
            schoolId: session.schoolId,
            role: "STUDENT",
          },
        },
        orderBy: [
          { createdAt: "asc" },
          { student: { firstName: "asc" } },
          { studentId: "asc" },
        ],
        select: { studentId: true },
      });

      let targetStudentId: string | undefined;
      if (studentIdParam) {
        const isLinked = links.some((link) => link.studentId === studentIdParam);
        if (!isLinked) {
          throw new ApiError(
            403,
            "FORBIDDEN",
            "You are not linked to this student"
          );
        }
        targetStudentId = studentIdParam;
      } else {
        targetStudentId = links[0]?.studentId;
      }

      if (!targetStudentId) {
        return NextResponse.json({ attendances: [] }, { status: 200 });
      }

      const attendances = await prisma.attendance.findMany({
        where: {
          schoolId: session.schoolId,
          targetUserId: targetStudentId,
          role: "STUDENT",
          ...(dateFilter ? { date: dateFilter } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(scheduleSlotIdParam ? { scheduleSlotId: scheduleSlotIdParam } : {}),
        },
        include: ATTENDANCE_INCLUDE,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      });

      return NextResponse.json(
        { attendances, studentId: targetStudentId },
        { status: 200 }
      );
    }

    if (session.role === "TEACHER") {
      if (scheduleSlotIdParam) {
        const slot = await prisma.scheduleSlot.findUnique({
          where: { id: scheduleSlotIdParam },
          select: {
            id: true,
            classSubject: {
              select: {
                teacherId: true,
                class: { select: { schoolId: true } },
              },
            },
          },
        });

        if (!slot || slot.classSubject.class.schoolId !== session.schoolId) {
          throw new ApiError(404, "NOT_FOUND", "Schedule slot not found");
        }
        if (slot.classSubject.teacherId !== session.id) {
          throw new ApiError(
            403,
            "FORBIDDEN",
            "You are not assigned to this schedule slot"
          );
        }
      }

      let scopeWhere: Prisma.AttendanceWhereInput;
      if (roleFilter === "TEACHER") {
        scopeWhere = {
          role: "TEACHER",
          targetUserId: session.id,
        };
      } else if (roleFilter === "STUDENT" || scheduleSlotIdParam) {
        scopeWhere = {
          role: "STUDENT",
          ...(scheduleSlotIdParam ? { scheduleSlotId: scheduleSlotIdParam } : {}),
          scheduleSlot: {
            classSubject: {
              teacherId: session.id,
              class: { schoolId: session.schoolId },
            },
          },
        };
      } else {
        scopeWhere = {
          OR: [
            {
              role: "STUDENT",
              scheduleSlot: {
                classSubject: {
                  teacherId: session.id,
                  class: { schoolId: session.schoolId },
                },
              },
            },
            {
              role: "TEACHER",
              targetUserId: session.id,
            },
          ],
        };
      }

      const attendances = await prisma.attendance.findMany({
        where: {
          schoolId: session.schoolId,
          ...(dateFilter ? { date: dateFilter } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
          ...scopeWhere,
        },
        include: ATTENDANCE_INCLUDE,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      });

      return NextResponse.json({ attendances }, { status: 200 });
    }

    // ADMIN: all school student & teacher attendance records
    const where: Prisma.AttendanceWhereInput = {
      schoolId: session.schoolId,
      ...(roleFilter ? { role: roleFilter } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(dateFilter ? { date: dateFilter } : {}),
      ...(scheduleSlotIdParam ? { scheduleSlotId: scheduleSlotIdParam } : {}),
      ...(targetUserIdParam ? { targetUserId: targetUserIdParam } : {}),
      ...(classIdParam
        ? {
            OR: [
              {
                scheduleSlot: {
                  classSubject: {
                    classId: classIdParam,
                  },
                },
              },
              {
                scheduleSlotId: null,
                role: "STUDENT",
                targetUser: {
                  enrollments: {
                    some: {
                      classId: classIdParam,
                      isActive: true,
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const attendances = await prisma.attendance.findMany({
      where,
      include: ATTENDANCE_INCLUDE,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ attendances }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, ["TEACHER", "ADMIN"]);
    const body = await parseJsonBodyNoUploads(req, createAttendanceSchema);
    const normalizedDate = normalizeUtcDateMidnight(body.date);

    const isBatch = "entries" in body;
    const entries = isBatch
      ? body.entries
      : [{ targetUserId: body.targetUserId, status: body.status }];

    const seenTargets = new Set<string>();
    for (const entry of entries) {
      if (seenTargets.has(entry.targetUserId)) {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          `Duplicate targetUserId in entries: ${entry.targetUserId}`
        );
      }
      seenTargets.add(entry.targetUserId);
    }

    if (session.role === "TEACHER") {
      if (body.role === "TEACHER") {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Teachers cannot record teacher attendance"
        );
      }

      const scheduleSlotId = body.scheduleSlotId?.trim();
      if (!scheduleSlotId) {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "scheduleSlotId is required for teacher roll-call"
        );
      }

      for (const entry of entries) {
        if (entry.status === "EXCUSED") {
          throw new ApiError(
            403,
            "FORBIDDEN",
            "Only Vie Scolaire can mark an absence as excused"
          );
        }
      }

      const scheduleSlot = await prisma.scheduleSlot.findUnique({
        where: { id: scheduleSlotId },
        include: {
          classSubject: {
            select: {
              id: true,
              classId: true,
              teacherId: true,
              class: {
                select: {
                  id: true,
                  schoolId: true,
                  academicYear: true,
                },
              },
            },
          },
        },
      });

      if (
        !scheduleSlot ||
        scheduleSlot.classSubject.class.schoolId !== session.schoolId
      ) {
        throw new ApiError(404, "NOT_FOUND", "Schedule slot not found");
      }

      if (scheduleSlot.classSubject.teacherId !== session.id) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "You can only record roll-call for your own scheduled slots"
        );
      }

      const targetIds = [...seenTargets];
      const activeEnrollments = await prisma.studentEnrollment.findMany({
        where: {
          classId: scheduleSlot.classSubject.classId,
          academicYear: scheduleSlot.classSubject.class.academicYear,
          studentId: { in: targetIds },
          isActive: true,
          student: {
            schoolId: session.schoolId,
            role: "STUDENT",
            isActive: true,
          },
        },
        select: { studentId: true },
      });

      const enrolledSet = new Set(activeEnrollments.map((e) => e.studentId));
      const unenrolled = targetIds.filter((id) => !enrolledSet.has(id));
      if (unenrolled.length > 0) {
        throw new ApiError(
          400,
          "STUDENT_NOT_ENROLLED",
          "One or more students are not actively enrolled in this class",
          { studentIds: unenrolled }
        );
      }

      const attendances = await withP2002Retry(() =>
        prisma.$transaction(
          entries.map((entry) =>
            prisma.attendance.upsert({
              where: {
                targetUserId_scheduleSlotId_date: {
                  targetUserId: entry.targetUserId,
                  scheduleSlotId: scheduleSlot.id,
                  date: normalizedDate,
                },
              },
              update: {
                status: entry.status,
                recordedById: session.id,
              },
              create: {
                schoolId: session.schoolId,
                targetUserId: entry.targetUserId,
                role: "STUDENT",
                scheduleSlotId: scheduleSlot.id,
                date: normalizedDate,
                status: entry.status,
                recordedById: session.id,
              },
              include: ATTENDANCE_INCLUDE,
            })
          )
        )
      );

      return NextResponse.json(
        {
          attendances,
          ...(attendances.length === 1 ? { attendance: attendances[0] } : {}),
        },
        { status: 201 }
      );
    }

    // ADMIN: record TEACHER or STUDENT attendance (ABSENT | LATE; EXCUSED requires /justify)
    const targetRole: AttendanceRole = body.role ?? "TEACHER";
    const scheduleSlotId = body.scheduleSlotId?.trim() || null;

    for (const entry of entries) {
      if (entry.status === "EXCUSED") {
        throw new ApiError(
          session.adminType === "VIE_SCOLAIRE" ? 400 : 403,
          session.adminType === "VIE_SCOLAIRE"
            ? "VALIDATION_ERROR"
            : "FORBIDDEN",
          "Use PATCH /api/v1/attendance/[id]/justify (Vie Scolaire only) to mark an absence as excused"
        );
      }
      if (targetRole === "TEACHER" && entry.status === "PRESENT") {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "Teacher attendance recording supports ABSENT or LATE"
        );
      }
    }

    if (scheduleSlotId) {
      const slot = await prisma.scheduleSlot.findUnique({
        where: { id: scheduleSlotId },
        select: {
          id: true,
          classSubject: {
            select: {
              classId: true,
              teacherId: true,
              class: {
                select: {
                  schoolId: true,
                  academicYear: true,
                },
              },
            },
          },
        },
      });
      if (!slot || slot.classSubject.class.schoolId !== session.schoolId) {
        throw new ApiError(404, "NOT_FOUND", "Schedule slot not found");
      }
      if (targetRole === "STUDENT") {
        const targetIds = [...seenTargets];
        const enrollments = await prisma.studentEnrollment.findMany({
          where: {
            classId: slot.classSubject.classId,
            academicYear: slot.classSubject.class.academicYear,
            studentId: { in: targetIds },
            isActive: true,
          },
          select: { studentId: true },
        });
        const enrolledSet = new Set(enrollments.map((e) => e.studentId));
        const unenrolled = targetIds.filter((id) => !enrolledSet.has(id));
        if (unenrolled.length > 0) {
          throw new ApiError(
            400,
            "STUDENT_NOT_ENROLLED",
            "One or more students are not actively enrolled in this class",
            { studentIds: unenrolled }
          );
        }
      }
    }

    const targetIds = [...seenTargets];
    const targetUsers = await prisma.user.findMany({
      where: {
        id: { in: targetIds },
      },
      select: {
        id: true,
        schoolId: true,
        role: true,
        isActive: true,
      },
    });

    const userMap = new Map(targetUsers.map((u) => [u.id, u]));
    for (const targetId of targetIds) {
      const user = userMap.get(targetId);
      if (!user || user.schoolId !== session.schoolId) {
        throw new ApiError(404, "NOT_FOUND", "Target user not found in school");
      }
      if (user.role !== targetRole) {
        throw new ApiError(
          400,
          "ROLE_MISMATCH",
          `Target user role is ${user.role}, expected ${targetRole}`
        );
      }
    }

    const attendances = await withP2002Retry(() =>
      prisma.$transaction(
        entries.map((entry) =>
          scheduleSlotId
            ? prisma.attendance.upsert({
                where: {
                  targetUserId_scheduleSlotId_date: {
                    targetUserId: entry.targetUserId,
                    scheduleSlotId,
                    date: normalizedDate,
                  },
                },
                update: {
                  status: entry.status,
                  recordedById: session.id,
                },
                create: {
                  schoolId: session.schoolId,
                  targetUserId: entry.targetUserId,
                  role: targetRole,
                  scheduleSlotId,
                  date: normalizedDate,
                  status: entry.status,
                  recordedById: session.id,
                },
                include: ATTENDANCE_INCLUDE,
              })
            : prisma.attendance.create({
                data: {
                  schoolId: session.schoolId,
                  targetUserId: entry.targetUserId,
                  role: targetRole,
                  scheduleSlotId: null,
                  date: normalizedDate,
                  status: entry.status,
                  recordedById: session.id,
                },
                include: ATTENDANCE_INCLUDE,
              })
        )
      )
    );

    return NextResponse.json(
      {
        attendances,
        ...(attendances.length === 1 ? { attendance: attendances[0] } : {}),
      },
      { status: 201 }
    );
  } catch (err) {
    return jsonError(err);
  }
}
