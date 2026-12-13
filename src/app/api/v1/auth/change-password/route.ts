import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";
import {
  attachSessionCookie,
  createSession,
  normalizeLocale,
  type SessionUser,
} from "@/lib/auth/session";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

export async function POST(req: Request) {
  try {
    const session = await requireSession(req);
    const body = await parseJsonBodyNoUploads(req, changePasswordSchema);

    const user = await prisma.user.findUnique({
      where: { id: session.id },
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
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      throw new ApiError(401, "UNAUTHORIZED", "Account inactive or not found");
    }

    const currentValid = await verifyPassword(body.currentPassword, user.passwordHash);
    if (!currentValid) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Current password is incorrect");
    }

    const newHash = await hashPassword(body.newPassword);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
      },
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
      },
    });

    const updatedSession: SessionUser = {
      id: updated.id,
      schoolId: updated.schoolId,
      role: updated.role,
      adminType: updated.adminType,
      identifier: updated.identifier,
      firstName: updated.firstName,
      lastName: updated.lastName,
      locale: normalizeLocale(updated.locale),
      mustChangePassword: updated.mustChangePassword,
    };

    const token = await createSession(updatedSession);
    const response = NextResponse.json({ user: updatedSession }, { status: 200 });
    attachSessionCookie(response, token, req);
    return response;
  } catch (err) {
    return jsonError(err);
  }
}
