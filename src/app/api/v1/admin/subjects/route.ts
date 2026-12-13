import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";

const createSubjectSchema = z.object({
  kind: z.literal("SUBJECT").optional(),
  nameFr: z.string().trim().min(1),
  nameAr: z.string().trim().min(1),
  nameEn: z.string().trim().min(1),
  defaultCoefficient: z.number().positive(),
});

const assignClassSubjectSchema = z.object({
  kind: z.literal("CLASS_SUBJECT").optional(),
  classId: z.string().trim().min(1),
  subjectId: z.string().trim().min(1),
  teacherId: z.string().trim().min(1),
  coefficient: z.number().positive(),
});

const subjectMutationSchema = z.union([
  createSubjectSchema,
  assignClassSubjectSchema,
]);

export async function GET(req: Request) {
  try {
    const session = await requireSession(req);

    const [subjects, classSubjects] = await Promise.all([
      prisma.subject.findMany({
        where: { schoolId: session.schoolId },
        orderBy: { nameFr: "asc" },
      }),
      prisma.classSubject.findMany({
        where: {
          class: { schoolId: session.schoolId },
        },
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
        orderBy: [
          { class: { name: "asc" } },
          { subject: { nameFr: "asc" } },
        ],
      }),
    ]);

    return NextResponse.json({ subjects, classSubjects }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, ["ADMIN"]);
    const body = await parseJsonBodyNoUploads(req, subjectMutationSchema);

    if ("nameFr" in body) {
      const existing = await prisma.subject.findUnique({
        where: {
          schoolId_nameFr: {
            schoolId: session.schoolId,
            nameFr: body.nameFr,
          },
        },
        select: { id: true },
      });

      if (existing) {
        throw new ApiError(
          409,
          "SUBJECT_ALREADY_EXISTS",
          `Subject "${body.nameFr}" already exists`,
          { nameFr: body.nameFr }
        );
      }

      const subject = await prisma.subject.create({
        data: {
          schoolId: session.schoolId,
          nameFr: body.nameFr,
          nameAr: body.nameAr,
          nameEn: body.nameEn,
          defaultCoefficient: body.defaultCoefficient,
        },
      });

      return NextResponse.json({ subject }, { status: 201 });
    }

    const [targetClass, targetSubject, targetTeacher] = await Promise.all([
      prisma.class.findUnique({
        where: { id: body.classId },
        select: { id: true, schoolId: true },
      }),
      prisma.subject.findUnique({
        where: { id: body.subjectId },
        select: { id: true, schoolId: true },
      }),
      prisma.user.findUnique({
        where: { id: body.teacherId },
        select: { id: true, schoolId: true, role: true },
      }),
    ]);

    if (!targetClass || !targetSubject || !targetTeacher) {
      throw new ApiError(404, "NOT_FOUND", "Class, subject, or teacher not found");
    }

    if (
      targetClass.schoolId !== session.schoolId ||
      targetSubject.schoolId !== session.schoolId ||
      targetTeacher.schoolId !== session.schoolId
    ) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Cannot assign class subjects across schools"
      );
    }

    if (targetTeacher.role !== "TEACHER") {
      throw new ApiError(
        400,
        "INVALID_ROLE",
        "Assigned user must have the TEACHER role"
      );
    }

    const classSubject = await prisma.classSubject.upsert({
      where: {
        classId_subjectId: {
          classId: targetClass.id,
          subjectId: targetSubject.id,
        },
      },
      update: {
        teacherId: targetTeacher.id,
        coefficient: body.coefficient,
      },
      create: {
        classId: targetClass.id,
        subjectId: targetSubject.id,
        teacherId: targetTeacher.id,
        coefficient: body.coefficient,
      },
      include: {
        class: {
          select: { id: true, name: true, level: true, academicYear: true },
        },
        subject: true,
        teacher: {
          select: { id: true, firstName: true, lastName: true, identifier: true },
        },
      },
    });

    return NextResponse.json({ classSubject }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
