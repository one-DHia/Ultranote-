import { NextResponse } from "next/server";
import { z } from "zod";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { generateTemporaryPassword, hashPassword } from "@/lib/auth/password";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";
import {
  generateIdentifier,
  normalizeCustomIdentifier,
  validateCustomIdentifier,
} from "@/lib/accounts/identifier";

const USER_PUBLIC_SELECT = {
  id: true,
  schoolId: true,
  role: true,
  adminType: true,
  identifier: true,
  firstName: true,
  lastName: true,
  locale: true,
  mustChangePassword: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

const createUserSchema = z.object({
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  role: z.enum(["STUDENT", "PARENT", "TEACHER", "ADMIN"]),
  adminType: z.enum(["DIRECTION", "VIE_SCOLAIRE"]).nullable().optional(),
  classId: z.string().trim().min(1).optional(),
  customIdentifier: z.string().trim().min(1).optional(),
  locale: z.enum(["fr", "ar", "en"]).optional(),
});

const patchUserSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("RESET_PASSWORD"),
    userId: z.string().trim().min(1),
  }),
  z.object({
    action: z.literal("LINK_PARENT"),
    parentId: z.string().trim().min(1),
    studentId: z.string().trim().min(1),
  }),
]);

export async function GET(req: Request) {
  try {
    const session = await requireSession(req, ["ADMIN"]);
    const url = new URL(req.url);
    const roleParam = url.searchParams.get("role")?.trim() || "";
    const classIdParam = url.searchParams.get("classId")?.trim() || "";

    let roleFilter: Role | undefined;
    if (roleParam) {
      if (
        roleParam !== "STUDENT" &&
        roleParam !== "PARENT" &&
        roleParam !== "TEACHER" &&
        roleParam !== "ADMIN"
      ) {
        throw new ApiError(400, "VALIDATION_ERROR", "Invalid role query parameter");
      }
      roleFilter = roleParam;
    }

    const users = await prisma.user.findMany({
      where: {
        schoolId: session.schoolId,
        ...(roleFilter ? { role: roleFilter } : {}),
        ...(classIdParam
          ? {
              enrollments: {
                some: {
                  classId: classIdParam,
                  isActive: true,
                },
              },
            }
          : {}),
      },
      orderBy: [{ role: "asc" }, { lastName: "asc" }, { firstName: "asc" }],
      select: {
        ...USER_PUBLIC_SELECT,
        enrollments: {
          where: { isActive: true },
          select: {
            id: true,
            classId: true,
            academicYear: true,
            class: {
              select: {
                id: true,
                name: true,
                level: true,
                academicYear: true,
              },
            },
          },
        },
        parentLinks: {
          select: {
            id: true,
            studentId: true,
            student: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                identifier: true,
              },
            },
          },
        },
        studentLinks: {
          select: {
            id: true,
            parentId: true,
            parent: {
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
    });

    return NextResponse.json({ users }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, ["ADMIN"]);
    const body = await parseJsonBodyNoUploads(req, createUserSchema);

    if (body.role === "ADMIN" && !body.adminType) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "adminType is required when creating an ADMIN account"
      );
    }

    if (body.role !== "ADMIN" && body.adminType != null) {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "adminType must be null for non-ADMIN accounts"
      );
    }

    if (body.classId && body.role !== "STUDENT") {
      throw new ApiError(
        400,
        "VALIDATION_ERROR",
        "classId can only be assigned to STUDENT accounts"
      );
    }

    let identifier: string;
    if (body.customIdentifier) {
      if (!validateCustomIdentifier(body.customIdentifier, body.role)) {
        throw new ApiError(
          400,
          "INVALID_IDENTIFIER",
          "Custom identifier must match name.surname.<role>@ultranote.com for the selected role"
        );
      }
      identifier = normalizeCustomIdentifier(body.customIdentifier);
    } else {
      identifier = generateIdentifier(body.firstName, body.lastName, body.role);
    }

    const existing = await prisma.user.findUnique({
      where: { identifier },
      select: { id: true },
    });

    if (existing) {
      throw new ApiError(
        409,
        "DUPLICATE_IDENTIFIER",
        `An account with identifier ${identifier} already exists`,
        { identifier }
      );
    }

    let targetClass: { id: string; schoolId: string; academicYear: string } | null = null;
    if (body.classId) {
      targetClass = await prisma.class.findUnique({
        where: { id: body.classId },
        select: { id: true, schoolId: true, academicYear: true },
      });
      if (!targetClass) {
        throw new ApiError(404, "NOT_FOUND", "Target class not found");
      }
      if (targetClass.schoolId !== session.schoolId) {
        throw new ApiError(403, "FORBIDDEN", "Cannot enroll student into another school's class");
      }
    }

    const temporaryPassword = generateTemporaryPassword(12);
    const passwordHash = await hashPassword(temporaryPassword);

    const createdUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          schoolId: session.schoolId,
          role: body.role,
          adminType: body.role === "ADMIN" ? body.adminType! : null,
          identifier,
          passwordHash,
          firstName: body.firstName,
          lastName: body.lastName,
          locale: body.locale ?? "fr",
          mustChangePassword: true,
          isActive: true,
        },
        select: USER_PUBLIC_SELECT,
      });

      if (body.role === "STUDENT" && targetClass) {
        await tx.studentEnrollment.create({
          data: {
            studentId: user.id,
            classId: targetClass.id,
            academicYear: targetClass.academicYear,
            isActive: true,
          },
        });
      }

      return user;
    });

    return NextResponse.json(
      { user: createdUser, temporaryPassword },
      { status: 201 }
    );
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await requireSession(req, ["ADMIN"]);
    const body = await parseJsonBodyNoUploads(req, patchUserSchema);

    if (body.action === "RESET_PASSWORD") {
      const targetUser = await prisma.user.findUnique({
        where: { id: body.userId },
        select: { id: true, schoolId: true },
      });

      if (!targetUser) {
        throw new ApiError(404, "NOT_FOUND", "User not found");
      }
      if (targetUser.schoolId !== session.schoolId) {
        throw new ApiError(403, "FORBIDDEN", "Cannot manage users from another school");
      }

      const temporaryPassword = generateTemporaryPassword(12);
      const passwordHash = await hashPassword(temporaryPassword);

      const user = await prisma.user.update({
        where: { id: targetUser.id },
        data: {
          passwordHash,
          mustChangePassword: true,
        },
        select: USER_PUBLIC_SELECT,
      });

      return NextResponse.json({ user, temporaryPassword }, { status: 200 });
    }

    const [parent, student] = await Promise.all([
      prisma.user.findUnique({
        where: { id: body.parentId },
        select: { id: true, schoolId: true, role: true },
      }),
      prisma.user.findUnique({
        where: { id: body.studentId },
        select: { id: true, schoolId: true, role: true },
      }),
    ]);

    if (!parent || !student) {
      throw new ApiError(404, "NOT_FOUND", "Parent or student user not found");
    }

    if (parent.schoolId !== session.schoolId || student.schoolId !== session.schoolId) {
      throw new ApiError(403, "FORBIDDEN", "Cannot link users from another school");
    }

    if (parent.role !== "PARENT" || student.role !== "STUDENT") {
      throw new ApiError(
        400,
        "INVALID_ROLE",
        "LINK_PARENT requires a PARENT account and a STUDENT account"
      );
    }

    const link = await prisma.parentStudent.upsert({
      where: {
        parentId_studentId: {
          parentId: parent.id,
          studentId: student.id,
        },
      },
      update: {},
      create: {
        parentId: parent.id,
        studentId: student.id,
      },
    });

    return NextResponse.json({ link }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}
