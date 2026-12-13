import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { verifyPassword } from "@/lib/auth/password";
import { ApiError, jsonError } from "@/lib/auth/rbac";
import {
  attachSessionCookie,
  createSession,
  normalizeLocale,
  type SessionUser,
} from "@/lib/auth/session";

const loginSchema = z.object({
  identifier: z.string().trim().min(1),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await parseJsonBodyNoUploads(req, loginSchema);
    const identifier = body.identifier.trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { identifier },
      select: {
        id: true,
        schoolId: true,
        role: true,
        adminType: true,
        identifier: true,
        passwordHash: true,
        firstName: true,
        lastName: true,
        locale: true,
        mustChangePassword: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid identifier or password");
    }

    const passwordValid = await verifyPassword(body.password, user.passwordHash);
    if (!passwordValid) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid identifier or password");
    }

    const sessionUser: SessionUser = {
      id: user.id,
      schoolId: user.schoolId,
      role: user.role,
      adminType: user.adminType,
      identifier: user.identifier,
      firstName: user.firstName,
      lastName: user.lastName,
      locale: normalizeLocale(user.locale),
      mustChangePassword: user.mustChangePassword,
    };

    const token = await createSession(sessionUser);
    const response = NextResponse.json({ user: sessionUser }, { status: 200 });
    attachSessionCookie(response, token, req);
    return response;
  } catch (err) {
    return jsonError(err);
  }
}
