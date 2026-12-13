import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads, withP2002Retry } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";
import { assertTermAccessible } from "@/lib/terms/guard";
import { buildStudentTermDossier } from "@/lib/grades/dossier";

const termCodeSchema = z.enum(["T1", "T2", "T3"]);

const gradeEntrySchema = z.object({
  studentId: z.string().trim().min(1),
  score: z.number().finite().nullable(),
  isAbsent: z.boolean(),
  comment: z.string().trim().max(500).optional(),
});

const upsertGradesSchema = z.object({
  evaluationId: z.string().trim().min(1),
  entries: z.array(gradeEntrySchema).min(1),
});

const GRADE_INCLUDE = {
  student: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      identifier: true,
    },
  },
  evaluation: {
    include: {
      classSubject: {
        include: {
          class: {
            select: {
              id: true,
              name: true,
              level: true,
              academicYear: true,
            },
          },
          subject: true,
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
        },
      },
    },
  },
} as const;

export async function GET(req: Request) {
  try {
    const session = await requireSession(req);
    const url = new URL(req.url);
    const termParam = url.searchParams.get("term")?.trim() || "T1";
    const parsedTerm = termCodeSchema.safeParse(termParam);

    if (!parsedTerm.success) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "Query parameter 'term' must be T1, T2, or T3"
      );
    }

    const term = await assertTermAccessible(
      session.schoolId,
      parsedTerm.data,
      "read"
    );

    const studentIdParam = url.searchParams.get("studentId")?.trim() || undefined;
    const classSubjectIdParam =
      url.searchParams.get("classSubjectId")?.trim() || undefined;
    const evaluationIdParam =
      url.searchParams.get("evaluationId")?.trim() || undefined;

    if (session.role === "STUDENT") {
      if (studentIdParam && studentIdParam !== session.id) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Students can only access their own grades"
        );
      }

      const [dossier, grades] = await Promise.all([
        buildStudentTermDossier(session.schoolId, session.id, term),
        prisma.grade.findMany({
          where: {
            studentId: session.id,
            evaluation: {
              termId: term.id,
              classSubject: { class: { schoolId: session.schoolId } },
              ...(classSubjectIdParam ? { classSubjectId: classSubjectIdParam } : {}),
            },
            ...(evaluationIdParam ? { evaluationId: evaluationIdParam } : {}),
          },
          include: GRADE_INCLUDE,
          orderBy: [{ evaluation: { date: "asc" } }, { createdAt: "asc" }],
        }),
      ]);

      return NextResponse.json(
        {
          term: dossier.term,
          activeClass: dossier.activeClass,
          subjects: dossier.subjects,
          generalAverage: dossier.generalAverage,
          grades,
        },
        { status: 200 }
      );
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
        return NextResponse.json(
          {
            term: {
              id: term.id,
              code: term.code,
              status: term.status,
              academicYear: term.academicYear,
            },
            activeClass: null,
            subjects: [],
            generalAverage: null,
            grades: [],
          },
          { status: 200 }
        );
      }

      const [dossier, grades] = await Promise.all([
        buildStudentTermDossier(session.schoolId, targetStudentId, term),
        prisma.grade.findMany({
          where: {
            studentId: targetStudentId,
            evaluation: {
              termId: term.id,
              classSubject: { class: { schoolId: session.schoolId } },
              ...(classSubjectIdParam ? { classSubjectId: classSubjectIdParam } : {}),
            },
            ...(evaluationIdParam ? { evaluationId: evaluationIdParam } : {}),
          },
          include: GRADE_INCLUDE,
          orderBy: [{ evaluation: { date: "asc" } }, { createdAt: "asc" }],
        }),
      ]);

      return NextResponse.json(
        {
          term: dossier.term,
          studentId: targetStudentId,
          activeClass: dossier.activeClass,
          subjects: dossier.subjects,
          generalAverage: dossier.generalAverage,
          grades,
        },
        { status: 200 }
      );
    }

    if (session.role === "TEACHER") {
      let scopedClassId: string | undefined;

      if (classSubjectIdParam) {
        const cs = await prisma.classSubject.findUnique({
          where: { id: classSubjectIdParam },
          select: {
            id: true,
            classId: true,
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
        scopedClassId = cs.classId;
      }

      if (evaluationIdParam) {
        const evalRecord = await prisma.evaluation.findUnique({
          where: { id: evaluationIdParam },
          select: {
            id: true,
            classSubject: {
              select: {
                classId: true,
                teacherId: true,
                class: { select: { schoolId: true } },
              },
            },
          },
        });
        if (
          !evalRecord ||
          evalRecord.classSubject.class.schoolId !== session.schoolId
        ) {
          throw new ApiError(404, "NOT_FOUND", "Evaluation not found");
        }
        if (evalRecord.classSubject.teacherId !== session.id) {
          throw new ApiError(
            403,
            "FORBIDDEN",
            "You are not assigned to this evaluation's class subject"
          );
        }
        scopedClassId = evalRecord.classSubject.classId;
      }

      const [grades, enrolledStudents] = await Promise.all([
        prisma.grade.findMany({
          where: {
            ...(studentIdParam ? { studentId: studentIdParam } : {}),
            ...(evaluationIdParam ? { evaluationId: evaluationIdParam } : {}),
            evaluation: {
              termId: term.id,
              classSubject: {
                teacherId: session.id,
                class: { schoolId: session.schoolId },
                ...(classSubjectIdParam ? { id: classSubjectIdParam } : {}),
              },
            },
          },
          include: GRADE_INCLUDE,
          orderBy: [
            { student: { lastName: "asc" } },
            { student: { firstName: "asc" } },
          ],
        }),
        scopedClassId
          ? prisma.studentEnrollment.findMany({
              where: {
                classId: scopedClassId,
                academicYear: term.academicYear,
                isActive: true,
                student: {
                  schoolId: session.schoolId,
                  role: "STUDENT",
                  isActive: true,
                },
              },
              orderBy: [
                { student: { lastName: "asc" } },
                { student: { firstName: "asc" } },
              ],
              select: {
                student: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    identifier: true,
                  },
                },
              },
            })
          : Promise.resolve([]),
      ]);

      return NextResponse.json(
        {
          term: {
            id: term.id,
            code: term.code,
            status: term.status,
            academicYear: term.academicYear,
          },
          grades,
          enrolledStudents: enrolledStudents.map((e) => e.student),
        },
        { status: 200 }
      );
    }

    // ADMIN: read-only school access
    if (studentIdParam) {
      const student = await prisma.user.findUnique({
        where: { id: studentIdParam },
        select: {
          id: true,
          schoolId: true,
          role: true,
          firstName: true,
          lastName: true,
          identifier: true,
        },
      });
      if (
        !student ||
        student.schoolId !== session.schoolId ||
        student.role !== "STUDENT"
      ) {
        throw new ApiError(404, "NOT_FOUND", "Student not found");
      }

      const [dossier, grades] = await Promise.all([
        buildStudentTermDossier(session.schoolId, student.id, term),
        prisma.grade.findMany({
          where: {
            studentId: student.id,
            evaluation: {
              termId: term.id,
              classSubject: { class: { schoolId: session.schoolId } },
              ...(classSubjectIdParam ? { classSubjectId: classSubjectIdParam } : {}),
            },
            ...(evaluationIdParam ? { evaluationId: evaluationIdParam } : {}),
          },
          include: GRADE_INCLUDE,
          orderBy: [{ evaluation: { date: "asc" } }, { createdAt: "asc" }],
        }),
      ]);

      return NextResponse.json(
        {
          term: dossier.term,
          student: {
            id: student.id,
            firstName: student.firstName,
            lastName: student.lastName,
            identifier: student.identifier,
          },
          activeClass: dossier.activeClass,
          subjects: dossier.subjects,
          generalAverage: dossier.generalAverage,
          grades,
        },
        { status: 200 }
      );
    }

    const grades = await prisma.grade.findMany({
      where: {
        ...(evaluationIdParam ? { evaluationId: evaluationIdParam } : {}),
        evaluation: {
          termId: term.id,
          classSubject: {
            class: { schoolId: session.schoolId },
            ...(classSubjectIdParam ? { id: classSubjectIdParam } : {}),
          },
        },
      },
      include: GRADE_INCLUDE,
      orderBy: [{ evaluation: { date: "asc" } }, { createdAt: "asc" }],
    });

    return NextResponse.json(
      {
        term: {
          id: term.id,
          code: term.code,
          status: term.status,
          academicYear: term.academicYear,
        },
        grades,
      },
      { status: 200 }
    );
  } catch (err) {
    return jsonError(err);
  }
}

async function handleUpsertGrades(req: Request) {
  try {
    // Explicit rule: TEACHER ONLY — ADMIN (DIRECTION / VIE_SCOLAIRE), STUDENT, PARENT -> 403
    const session = await requireSession(req, ["TEACHER"]);
    const body = await parseJsonBodyNoUploads(req, upsertGradesSchema);

    const evaluation = await prisma.evaluation.findUnique({
      where: { id: body.evaluationId },
      include: {
        classSubject: {
          include: {
            class: {
              select: {
                id: true,
                schoolId: true,
                academicYear: true,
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
      },
    });

    if (
      !evaluation ||
      evaluation.classSubject.class.schoolId !== session.schoolId
    ) {
      throw new ApiError(404, "NOT_FOUND", "Evaluation not found");
    }

    if (evaluation.classSubject.teacherId !== session.id) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "You can only enter grades for your assigned subjects"
      );
    }

    await assertTermAccessible(
      session.schoolId,
      evaluation.term.code,
      "write",
      evaluation.term.academicYear
    );

    const seenStudentIds = new Set<string>();
    for (const entry of body.entries) {
      if (seenStudentIds.has(entry.studentId)) {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          `Duplicate studentId in entries: ${entry.studentId}`
        );
      }
      seenStudentIds.add(entry.studentId);

      if (entry.isAbsent) {
        if (entry.score !== null) {
          throw new ApiError(
            400,
            "VALIDATION_ERROR",
            "Absent grade entries must have score set to null"
          );
        }
      } else {
        if (
          entry.score === null ||
          entry.score < 0 ||
          entry.score > evaluation.maxScore
        ) {
          throw new ApiError(
            400,
            "VALIDATION_ERROR",
            `Score must be between 0 and ${evaluation.maxScore} when student is not absent`
          );
        }
      }
    }

    const studentIds = [...seenStudentIds];
    const activeEnrollments = await prisma.studentEnrollment.findMany({
      where: {
        classId: evaluation.classSubject.classId,
        academicYear: evaluation.classSubject.class.academicYear,
        studentId: { in: studentIds },
        isActive: true,
        student: {
          schoolId: session.schoolId,
          role: "STUDENT",
        },
      },
      select: { studentId: true },
    });

    const enrolledSet = new Set(activeEnrollments.map((e) => e.studentId));
    const unenrolled = studentIds.filter((id) => !enrolledSet.has(id));
    if (unenrolled.length > 0) {
      throw new ApiError(
        400,
        "STUDENT_NOT_ENROLLED",
        "One or more students are not actively enrolled in this class",
        { studentIds: unenrolled }
      );
    }

    const grades = await withP2002Retry(() =>
      prisma.$transaction(
        body.entries.map((entry) =>
          prisma.grade.upsert({
            where: {
              evaluationId_studentId: {
                evaluationId: evaluation.id,
                studentId: entry.studentId,
              },
            },
            update: {
              score: entry.isAbsent ? null : entry.score,
              isAbsent: entry.isAbsent,
              comment: entry.comment ?? null,
            },
            create: {
              evaluationId: evaluation.id,
              studentId: entry.studentId,
              score: entry.isAbsent ? null : entry.score,
              isAbsent: entry.isAbsent,
              comment: entry.comment ?? null,
            },
            include: GRADE_INCLUDE,
          })
        )
      )
    );

    return NextResponse.json({ grades }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  return handleUpsertGrades(req);
}

export async function PATCH(req: Request) {
  return handleUpsertGrades(req);
}
