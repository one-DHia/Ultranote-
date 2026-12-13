import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";

const HOMEWORK_INCLUDE = {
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

const createHomeworkSchema = z.object({
  classSubjectId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(4000),
  dueDate: z.string().trim().min(1),
});

const updateHomeworkSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().min(1).max(4000).optional(),
    dueDate: z.string().trim().min(1).optional(),
  })
  .refine(
    (val) =>
      val.title !== undefined ||
      val.description !== undefined ||
      val.dueDate !== undefined,
    { message: "At least one field must be provided for update" }
  );

function parseDueDate(raw: string): Date {
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(400, "VALIDATION_ERROR", "Invalid dueDate");
  }
  return parsed;
}

export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const url = new URL(req.url);
    const classIdParam = url.searchParams.get("classId")?.trim() || undefined;
    const classSubjectIdParam =
      url.searchParams.get("classSubjectId")?.trim() || undefined;
    const studentIdParam = url.searchParams.get("studentId")?.trim() || undefined;

    if (session.role === "STUDENT") {
      if (studentIdParam && studentIdParam !== session.id) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Students can only view their own class homework"
        );
      }

      const enrollment = await prisma.studentEnrollment.findFirst({
        where: {
          studentId: session.id,
          isActive: true,
          class: { schoolId: session.schoolId },
        },
        orderBy: { startDate: "desc" },
        select: { classId: true },
      });

      if (!enrollment) {
        return NextResponse.json({ homework: [] }, { status: 200 });
      }

      const homework = await prisma.homework.findMany({
        where: {
          ...(classSubjectIdParam ? { classSubjectId: classSubjectIdParam } : {}),
          classSubject: {
            classId: enrollment.classId,
            class: { schoolId: session.schoolId },
          },
        },
        include: HOMEWORK_INCLUDE,
        orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      });

      return NextResponse.json({ homework }, { status: 200 });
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
        return NextResponse.json({ homework: [] }, { status: 200 });
      }

      const enrollment = await prisma.studentEnrollment.findFirst({
        where: {
          studentId: targetStudentId,
          isActive: true,
          class: { schoolId: session.schoolId },
        },
        orderBy: { startDate: "desc" },
        select: { classId: true },
      });

      if (!enrollment) {
        return NextResponse.json(
          { homework: [], studentId: targetStudentId },
          { status: 200 }
        );
      }

      const homework = await prisma.homework.findMany({
        where: {
          ...(classSubjectIdParam ? { classSubjectId: classSubjectIdParam } : {}),
          classSubject: {
            classId: enrollment.classId,
            class: { schoolId: session.schoolId },
          },
        },
        include: HOMEWORK_INCLUDE,
        orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      });

      return NextResponse.json(
        { homework, studentId: targetStudentId },
        { status: 200 }
      );
    }

    if (session.role === "TEACHER") {
      if (classSubjectIdParam) {
        const cs = await prisma.classSubject.findUnique({
          where: { id: classSubjectIdParam },
          select: {
            id: true,
            teacherId: true,
            class: { select: { schoolId: true } },
          },
        });
        if (!cs || cs.class.schoolId !== session.schoolId) {
          throw new ApiError(404, "NOT_FOUND", "Class subject not found");
        }
        if (cs.teacherId !== session.id) {
          throw new ApiError(
            403,
            "FORBIDDEN",
            "You are not assigned to this class subject"
          );
        }
      }

      const homework = await prisma.homework.findMany({
        where: {
          ...(classSubjectIdParam ? { classSubjectId: classSubjectIdParam } : {}),
          classSubject: {
            teacherId: session.id,
            class: { schoolId: session.schoolId },
            ...(classIdParam ? { classId: classIdParam } : {}),
          },
        },
        include: HOMEWORK_INCLUDE,
        orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
      });

      return NextResponse.json({ homework }, { status: 200 });
    }

    // ADMIN: read-only all school homework
    const homework = await prisma.homework.findMany({
      where: {
        ...(classSubjectIdParam ? { classSubjectId: classSubjectIdParam } : {}),
        classSubject: {
          class: { schoolId: session.schoolId },
          ...(classIdParam ? { classId: classIdParam } : {}),
        },
      },
      include: HOMEWORK_INCLUDE,
      orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ homework }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, ["TEACHER"]);
    const body = await parseJsonBodyNoUploads(req, createHomeworkSchema);
    const dueDate = parseDueDate(body.dueDate);

    const classSubject = await prisma.classSubject.findUnique({
      where: { id: body.classSubjectId },
      select: {
        id: true,
        teacherId: true,
        class: {
          select: {
            schoolId: true,
          },
        },
      },
    });

    if (!classSubject || classSubject.class.schoolId !== session.schoolId) {
      throw new ApiError(404, "NOT_FOUND", "Class subject not found");
    }

    if (classSubject.teacherId !== session.id) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You can only publish homework for your assigned classes and subjects"
      );
    }

    const homework = await prisma.homework.create({
      data: {
        classSubjectId: classSubject.id,
        title: body.title,
        description: body.description,
        dueDate,
      },
      include: HOMEWORK_INCLUDE,
    });

    return NextResponse.json({ homework }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await requireSession(req, ["TEACHER"]);
    const url = new URL(req.url);
    const homeworkId = url.searchParams.get("id")?.trim();

    if (!homeworkId) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "Query parameter 'id' is required"
      );
    }

    const body = await parseJsonBodyNoUploads(req, updateHomeworkSchema);

    const existing = await prisma.homework.findUnique({
      where: { id: homeworkId },
      include: {
        classSubject: {
          select: {
            teacherId: true,
            class: { select: { schoolId: true } },
          },
        },
      },
    });

    if (!existing || existing.classSubject.class.schoolId !== session.schoolId) {
      throw new ApiError(404, "NOT_FOUND", "Homework not found");
    }

    if (existing.classSubject.teacherId !== session.id) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You can only edit homework for your assigned classes and subjects"
      );
    }

    const dueDate =
      body.dueDate !== undefined ? parseDueDate(body.dueDate) : undefined;

    const homework = await prisma.homework.update({
      where: { id: existing.id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined
          ? { description: body.description }
          : {}),
        ...(dueDate !== undefined ? { dueDate } : {}),
      },
      include: HOMEWORK_INCLUDE,
    });

    return NextResponse.json({ homework }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await requireSession(req, ["TEACHER"]);
    const url = new URL(req.url);
    const homeworkId = url.searchParams.get("id")?.trim();

    if (!homeworkId) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "Query parameter 'id' is required"
      );
    }

    const existing = await prisma.homework.findUnique({
      where: { id: homeworkId },
      include: {
        classSubject: {
          select: {
            teacherId: true,
            class: { select: { schoolId: true } },
          },
        },
      },
    });

    if (!existing || existing.classSubject.class.schoolId !== session.schoolId) {
      throw new ApiError(404, "NOT_FOUND", "Homework not found");
    }

    if (existing.classSubject.teacherId !== session.id) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You can only delete homework for your assigned classes and subjects"
      );
    }

    await prisma.homework.delete({
      where: { id: existing.id },
    });

    return NextResponse.json(
      { deleted: true, id: existing.id },
      { status: 200 }
    );
  } catch (err) {
    return jsonError(err);
  }
}
