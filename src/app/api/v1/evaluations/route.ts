import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";
import { assertTermAccessible } from "@/lib/terms/guard";

const termCodeSchema = z.enum(["T1", "T2", "T3"]);

const EVALUATION_INCLUDE = {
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
  term: {
    select: {
      id: true,
      code: true,
      status: true,
      academicYear: true,
    },
  },
  _count: {
    select: {
      grades: true,
    },
  },
} as const;

const createEvaluationSchema = z.object({
  classSubjectId: z.string().trim().min(1),
  termCode: termCodeSchema,
  title: z.string().trim().min(1).max(200),
  type: z.enum(["HOMEWORK", "TEST", "EXAM", "CONTINUOUS"]),
  coefficient: z.number().finite().positive(),
  maxScore: z.number().finite().positive().default(20),
  date: z.string().trim().min(1),
});

const updateEvaluationSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    type: z.enum(["HOMEWORK", "TEST", "EXAM", "CONTINUOUS"]).optional(),
    coefficient: z.number().finite().positive().optional(),
    maxScore: z.number().finite().positive().optional(),
    date: z.string().trim().min(1).optional(),
  })
  .refine(
    (val) =>
      val.title !== undefined ||
      val.type !== undefined ||
      val.coefficient !== undefined ||
      val.maxScore !== undefined ||
      val.date !== undefined,
    { message: "At least one field must be provided for update" }
  );

export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const url = new URL(req.url);
    const termParam = url.searchParams.get("term")?.trim();

    const parsedTerm = termCodeSchema.safeParse(termParam);
    if (!parsedTerm.success) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "Query parameter 'term' is required and must be T1, T2, or T3"
      );
    }

    const term = await assertTermAccessible(
      session.schoolId,
      parsedTerm.data,
      "read"
    );

    const classSubjectId = url.searchParams.get("classSubjectId")?.trim() || undefined;
    const classId = url.searchParams.get("classId")?.trim() || undefined;
    const studentIdParam = url.searchParams.get("studentId")?.trim() || undefined;

    if (session.role === "TEACHER") {
      if (classSubjectId) {
        const cs = await prisma.classSubject.findUnique({
          where: { id: classSubjectId },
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

      const evaluations = await prisma.evaluation.findMany({
        where: {
          termId: term.id,
          classSubject: {
            teacherId: session.id,
            class: { schoolId: session.schoolId },
            ...(classId ? { classId } : {}),
          },
          ...(classSubjectId ? { classSubjectId } : {}),
        },
        include: EVALUATION_INCLUDE,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      });

      return NextResponse.json({ evaluations, term }, { status: 200 });
    }

    if (session.role === "STUDENT") {
      const enrollment = await prisma.studentEnrollment.findFirst({
        where: {
          studentId: session.id,
          academicYear: term.academicYear,
          isActive: true,
          class: { schoolId: session.schoolId },
        },
        orderBy: { startDate: "desc" },
        select: { classId: true },
      });

      const scopeFilter: Prisma.EvaluationWhereInput = enrollment
        ? {
            OR: [
              { classSubject: { classId: enrollment.classId } },
              { grades: { some: { studentId: session.id } } },
            ],
          }
        : {
            grades: { some: { studentId: session.id } },
          };

      const evaluations = await prisma.evaluation.findMany({
        where: {
          termId: term.id,
          classSubject: {
            class: { schoolId: session.schoolId },
          },
          ...(classSubjectId ? { classSubjectId } : {}),
          ...scopeFilter,
        },
        include: EVALUATION_INCLUDE,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      });

      return NextResponse.json({ evaluations, term }, { status: 200 });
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
        return NextResponse.json({ evaluations: [], term }, { status: 200 });
      }

      const enrollment = await prisma.studentEnrollment.findFirst({
        where: {
          studentId: targetStudentId,
          academicYear: term.academicYear,
          isActive: true,
          class: { schoolId: session.schoolId },
        },
        orderBy: { startDate: "desc" },
        select: { classId: true },
      });

      const scopeFilter: Prisma.EvaluationWhereInput = enrollment
        ? {
            OR: [
              { classSubject: { classId: enrollment.classId } },
              { grades: { some: { studentId: targetStudentId } } },
            ],
          }
        : {
            grades: { some: { studentId: targetStudentId } },
          };

      const evaluations = await prisma.evaluation.findMany({
        where: {
          termId: term.id,
          classSubject: {
            class: { schoolId: session.schoolId },
          },
          ...(classSubjectId ? { classSubjectId } : {}),
          ...scopeFilter,
        },
        include: EVALUATION_INCLUDE,
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      });

      return NextResponse.json({ evaluations, term }, { status: 200 });
    }

    // ADMIN (read-only)
    const evaluations = await prisma.evaluation.findMany({
      where: {
        termId: term.id,
        classSubject: {
          class: { schoolId: session.schoolId },
          ...(classId ? { classId } : {}),
        },
        ...(classSubjectId ? { classSubjectId } : {}),
      },
      include: EVALUATION_INCLUDE,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json({ evaluations, term }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, ["TEACHER"]);
    const body = await parseJsonBodyNoUploads(req, createEvaluationSchema);

    const parsedDate = new Date(body.date);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new ApiError(400, "VALIDATION_ERROR", "Invalid evaluation date");
    }

    const classSubject = await prisma.classSubject.findUnique({
      where: { id: body.classSubjectId },
      select: {
        id: true,
        teacherId: true,
        class: {
          select: {
            schoolId: true,
            academicYear: true,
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
        "You can only create evaluations for your assigned subjects"
      );
    }

    const term = await assertTermAccessible(
      session.schoolId,
      body.termCode,
      "write",
      classSubject.class.academicYear
    );

    const evaluation = await prisma.evaluation.create({
      data: {
        classSubjectId: classSubject.id,
        termId: term.id,
        title: body.title,
        type: body.type,
        coefficient: body.coefficient,
        maxScore: body.maxScore,
        date: parsedDate,
      },
      include: EVALUATION_INCLUDE,
    });

    return NextResponse.json({ evaluation }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await requireSession(req, ["TEACHER"]);
    const url = new URL(req.url);
    const evalId = url.searchParams.get("id")?.trim();

    if (!evalId) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "Query parameter 'id' is required"
      );
    }

    const body = await parseJsonBodyNoUploads(req, updateEvaluationSchema);

    const existing = await prisma.evaluation.findUnique({
      where: { id: evalId },
      include: {
        classSubject: {
          select: {
            teacherId: true,
            class: { select: { schoolId: true } },
          },
        },
        term: {
          select: {
            code: true,
            academicYear: true,
          },
        },
      },
    });

    if (
      !existing ||
      existing.classSubject.class.schoolId !== session.schoolId
    ) {
      throw new ApiError(404, "NOT_FOUND", "Evaluation not found");
    }

    if (existing.classSubject.teacherId !== session.id) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You can only edit evaluations for your assigned subjects"
      );
    }

    await assertTermAccessible(
      session.schoolId,
      existing.term.code,
      "write",
      existing.term.academicYear
    );

    let parsedDate: Date | undefined;
    if (body.date !== undefined) {
      parsedDate = new Date(body.date);
      if (Number.isNaN(parsedDate.getTime())) {
        throw new ApiError(400, "VALIDATION_ERROR", "Invalid evaluation date");
      }
    }

    if (body.maxScore !== undefined && body.maxScore < existing.maxScore) {
      const exceedingGrade = await prisma.grade.findFirst({
        where: {
          evaluationId: existing.id,
          score: { gt: body.maxScore },
        },
        select: { id: true },
      });
      if (exceedingGrade) {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "Cannot reduce maxScore below already recorded student scores"
        );
      }
    }

    const evaluation = await prisma.evaluation.update({
      where: { id: existing.id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.type !== undefined ? { type: body.type } : {}),
        ...(body.coefficient !== undefined
          ? { coefficient: body.coefficient }
          : {}),
        ...(body.maxScore !== undefined ? { maxScore: body.maxScore } : {}),
        ...(parsedDate !== undefined ? { date: parsedDate } : {}),
      },
      include: EVALUATION_INCLUDE,
    });

    return NextResponse.json({ evaluation }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await requireSession(req, ["TEACHER"]);
    const url = new URL(req.url);
    const evalId = url.searchParams.get("id")?.trim();

    if (!evalId) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "Query parameter 'id' is required"
      );
    }

    const existing = await prisma.evaluation.findUnique({
      where: { id: evalId },
      include: {
        classSubject: {
          select: {
            teacherId: true,
            class: { select: { schoolId: true } },
          },
        },
        term: {
          select: {
            code: true,
            academicYear: true,
          },
        },
      },
    });

    if (
      !existing ||
      existing.classSubject.class.schoolId !== session.schoolId
    ) {
      throw new ApiError(404, "NOT_FOUND", "Evaluation not found");
    }

    if (existing.classSubject.teacherId !== session.id) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You can only delete evaluations for your assigned subjects"
      );
    }

    await assertTermAccessible(
      session.schoolId,
      existing.term.code,
      "write",
      existing.term.academicYear
    );

    await prisma.evaluation.delete({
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
