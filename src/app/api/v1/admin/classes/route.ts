import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";

const createClassSchema = z.object({
  name: z.string().trim().min(1),
  level: z.string().trim().min(1),
  academicYear: z.string().trim().min(1).optional(),
});

export async function GET(req: Request) {
  try {
    const session = await requireSession(req, ["ADMIN", "TEACHER"]);
    const url = new URL(req.url);
    const academicYear = url.searchParams.get("academicYear")?.trim() || undefined;

    const classes = await prisma.class.findMany({
      where: {
        schoolId: session.schoolId,
        ...(academicYear ? { academicYear } : {}),
        ...(session.role === "TEACHER"
          ? {
              classSubjects: {
                some: {
                  teacherId: session.id,
                },
              },
            }
          : {}),
      },
      orderBy: [{ academicYear: "desc" }, { level: "asc" }, { name: "asc" }],
      include: {
        classSubjects: {
          include: {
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
          orderBy: {
            subject: { nameFr: "asc" },
          },
        },
        _count: {
          select: {
            enrollments: {
              where: { isActive: true },
            },
          },
        },
      },
    });

    return NextResponse.json({ classes }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, ["ADMIN"]);
    const body = await parseJsonBodyNoUploads(req, createClassSchema);

    let academicYear = body.academicYear;
    if (!academicYear) {
      const school = await prisma.school.findUnique({
        where: { id: session.schoolId },
        select: { academicYear: true },
      });
      if (!school) {
        throw new ApiError(404, "NOT_FOUND", "School not found");
      }
      academicYear = school.academicYear;
    }

    const existing = await prisma.class.findUnique({
      where: {
        schoolId_name_academicYear: {
          schoolId: session.schoolId,
          name: body.name,
          academicYear,
        },
      },
      select: { id: true },
    });

    if (existing) {
      throw new ApiError(
        409,
        "CLASS_ALREADY_EXISTS",
        `Class "${body.name}" already exists for ${academicYear}`,
        { name: body.name, academicYear }
      );
    }

    const createdClass = await prisma.class.create({
      data: {
        schoolId: session.schoolId,
        name: body.name,
        level: body.level,
        academicYear,
      },
    });

    return NextResponse.json({ class: createdClass }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
