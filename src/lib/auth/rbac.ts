import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma, type AdminType, type Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSession, normalizeLocale, type SessionUser } from "@/lib/auth/session";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function requireSession(
  req: Request,
  allowedRoles?: Role[],
  options?: { adminTypes?: AdminType[] }
): Promise<SessionUser> {
  const tokenUser = await getSession(req);
  if (!tokenUser) {
    throw new ApiError(401, "UNAUTHORIZED", "Authentication required");
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: tokenUser.id },
    select: {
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
    },
  });

  if (!dbUser || !dbUser.isActive) {
    throw new ApiError(401, "UNAUTHORIZED", "Session is invalid or account is inactive");
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(dbUser.role)) {
    throw new ApiError(403, "FORBIDDEN", "Insufficient role permissions");
  }

  if (options?.adminTypes && options.adminTypes.length > 0) {
    if (
      dbUser.role !== "ADMIN" ||
      !dbUser.adminType ||
      !options.adminTypes.includes(dbUser.adminType)
    ) {
      throw new ApiError(403, "FORBIDDEN", "Insufficient administration sub-role permissions");
    }
  }

  return {
    id: dbUser.id,
    schoolId: dbUser.schoolId,
    role: dbUser.role,
    adminType: dbUser.adminType,
    identifier: dbUser.identifier,
    firstName: dbUser.firstName,
    lastName: dbUser.lastName,
    locale: normalizeLocale(dbUser.locale),
    mustChangePassword: dbUser.mustChangePassword,
  };
}

export function jsonError(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      },
      { status: err.status }
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request payload",
          details: err.flatten(),
        },
      },
      { status: 400 }
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return NextResponse.json(
        {
          error: {
            code: "CONFLICT",
            message: "A record with this unique value already exists",
            details: err.meta,
          },
        },
        { status: 409 }
      );
    }
    if (err.code === "P2025") {
      return NextResponse.json(
        {
          error: {
            code: "NOT_FOUND",
            message: "Requested resource was not found",
            details: err.meta,
          },
        },
        { status: 404 }
      );
    }
    if (err.code === "P2003") {
      return NextResponse.json(
        {
          error: {
            code: "INVALID_REFERENCE",
            message: "Referenced resource does not exist",
            details: err.meta,
          },
        },
        { status: 400 }
      );
    }
  }

  console.error("Unhandled API error:", err);
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Internal server error",
      },
    },
    { status: 500 }
  );
}
