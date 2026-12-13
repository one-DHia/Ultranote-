import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";
import {
  detectScheduleConflict,
  type ScheduleSlotLike,
} from "@/lib/schedule/conflicts";

const SCHEDULE_SLOT_INCLUDE = {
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
} as const;

const createScheduleSlotSchema = z.object({
  classSubjectId: z.string().trim().min(1),
  dayOfWeek: z.number(),
  startTime: z.string().trim().min(1),
  endTime: z.string().trim().min(1),
  room: z.string().trim().min(1),
});

export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const url = new URL(req.url);
    const classIdParam = url.searchParams.get("classId")?.trim() || undefined;
    const teacherIdParam = url.searchParams.get("teacherId")?.trim() || undefined;
    const studentIdParam = url.searchParams.get("studentId")?.trim() || undefined;

    if (session.role === "STUDENT") {
      const enrollment = await prisma.studentEnrollment.findFirst({
        where: {
          studentId: session.id,
          isActive: true,
          class: {
            schoolId: session.schoolId,
          },
        },
        orderBy: { startDate: "desc" },
        select: { classId: true },
      });

      if (!enrollment) {
        return NextResponse.json({ slots: [] }, { status: 200 });
      }

      const slots = await prisma.scheduleSlot.findMany({
        where: {
          classSubject: {
            classId: enrollment.classId,
            class: { schoolId: session.schoolId },
          },
        },
        include: SCHEDULE_SLOT_INCLUDE,
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      });

      return NextResponse.json({ slots }, { status: 200 });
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
        return NextResponse.json({ slots: [] }, { status: 200 });
      }

      const enrollment = await prisma.studentEnrollment.findFirst({
        where: {
          studentId: targetStudentId,
          isActive: true,
          class: {
            schoolId: session.schoolId,
          },
        },
        orderBy: { startDate: "desc" },
        select: { classId: true },
      });

      if (!enrollment) {
        return NextResponse.json({ slots: [] }, { status: 200 });
      }

      const slots = await prisma.scheduleSlot.findMany({
        where: {
          classSubject: {
            classId: enrollment.classId,
            class: { schoolId: session.schoolId },
          },
        },
        include: SCHEDULE_SLOT_INCLUDE,
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      });

      return NextResponse.json({ slots }, { status: 200 });
    }

    if (session.role === "TEACHER") {
      const slots = await prisma.scheduleSlot.findMany({
        where: {
          classSubject: {
            teacherId: session.id,
            class: { schoolId: session.schoolId },
          },
        },
        include: SCHEDULE_SLOT_INCLUDE,
        orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      });

      return NextResponse.json({ slots }, { status: 200 });
    }

    // ADMIN: all school slots, optionally filtered by classId and/or teacherId
    const slots = await prisma.scheduleSlot.findMany({
      where: {
        classSubject: {
          class: { schoolId: session.schoolId },
          ...(classIdParam ? { classId: classIdParam } : {}),
          ...(teacherIdParam ? { teacherId: teacherIdParam } : {}),
        },
      },
      include: SCHEDULE_SLOT_INCLUDE,
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    });

    return NextResponse.json({ slots }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, ["ADMIN"]);
    const body = await parseJsonBodyNoUploads(req, createScheduleSlotSchema);

    const targetClassSubject = await prisma.classSubject.findUnique({
      where: { id: body.classSubjectId },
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
    });

    if (!targetClassSubject || targetClassSubject.class.schoolId !== session.schoolId) {
      throw new ApiError(404, "NOT_FOUND", "Class subject not found");
    }

    const existingRows = await prisma.scheduleSlot.findMany({
      where: {
        classSubject: {
          class: {
            schoolId: session.schoolId,
            academicYear: targetClassSubject.class.academicYear,
          },
        },
      },
      select: {
        id: true,
        dayOfWeek: true,
        startTime: true,
        endTime: true,
        room: true,
        classSubject: {
          select: {
            classId: true,
            teacherId: true,
          },
        },
      },
    });

    const existingSlots: ScheduleSlotLike[] = existingRows.map((row) => ({
      id: row.id,
      classId: row.classSubject.classId,
      teacherId: row.classSubject.teacherId,
      dayOfWeek: row.dayOfWeek,
      startTime: row.startTime,
      endTime: row.endTime,
      room: row.room,
    }));

    const conflict = detectScheduleConflict(existingSlots, {
      classId: targetClassSubject.classId,
      teacherId: targetClassSubject.teacherId,
      dayOfWeek: body.dayOfWeek,
      startTime: body.startTime,
      endTime: body.endTime,
      room: body.room,
    });

    if (!conflict.ok) {
      if (
        conflict.reason === "INVALID_DAY" ||
        conflict.reason === "INVALID_TIME_RANGE"
      ) {
        throw new ApiError(
          400,
          conflict.reason,
          conflict.reason === "INVALID_DAY"
            ? "Schedule slots are restricted to Sunday through Thursday (0..4)"
            : "Start time must be strictly before end time in HH:mm format"
        );
      }

      throw new ApiError(
        409,
        conflict.reason ?? "SCHEDULE_CONFLICT",
        "Schedule slot conflicts with an existing slot",
        { conflictingSlotId: conflict.conflictingSlotId }
      );
    }

    const slot = await prisma.scheduleSlot.create({
      data: {
        classSubjectId: targetClassSubject.id,
        dayOfWeek: body.dayOfWeek,
        startTime: body.startTime,
        endTime: body.endTime,
        room: body.room,
      },
      include: SCHEDULE_SLOT_INCLUDE,
    });

    return NextResponse.json({ slot }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await requireSession(req, ["ADMIN"]);
    const url = new URL(req.url);
    const slotId = url.searchParams.get("id")?.trim();

    if (!slotId) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "Query parameter 'id' is required"
      );
    }

    const slot = await prisma.scheduleSlot.findUnique({
      where: { id: slotId },
      select: {
        id: true,
        classSubject: {
          select: {
            class: {
              select: {
                schoolId: true,
              },
            },
          },
        },
      },
    });

    if (!slot || slot.classSubject.class.schoolId !== session.schoolId) {
      throw new ApiError(404, "NOT_FOUND", "Schedule slot not found");
    }

    await prisma.scheduleSlot.delete({
      where: { id: slot.id },
    });

    return NextResponse.json({ deleted: true, id: slot.id }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}
