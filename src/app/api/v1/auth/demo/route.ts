import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { ApiError, jsonError } from "@/lib/auth/rbac";
import {
  attachSessionCookie,
  createSession,
  normalizeLocale,
  type SessionUser,
} from "@/lib/auth/session";

const DEMO_PORTAL_MAP = {
  STUDENT: {
    identifier: "yasmine.mansouri.stu@ultranote.com",
    redirectTo: "/student",
  },
  PARENT: {
    identifier: "fatima.mansouri.par@ultranote.com",
    redirectTo: "/parent",
  },
  TEACHER: {
    identifier: "karim.meziane.prof@ultranote.com",
    redirectTo: "/teacher",
  },
  ADMIN_DIRECTION: {
    identifier: "rachid.saadi.adm@ultranote.com",
    redirectTo: "/admin",
  },
  ADMIN_VIE_SCOLAIRE: {
    identifier: "nadia.khelifi.adm@ultranote.com",
    redirectTo: "/admin",
  },
} as const;

const demoLoginSchema = z.object({
  portal: z.enum([
    "STUDENT",
    "PARENT",
    "TEACHER",
    "ADMIN_DIRECTION",
    "ADMIN_VIE_SCOLAIRE",
  ]),
});

export async function POST(req: Request) {
  try {
    if (process.env.NEXT_PUBLIC_DEMO_MODE === "false") {
      throw new ApiError(403, "DEMO_DISABLED", "Demo mode is disabled");
    }

    const body = await parseJsonBodyNoUploads(req, demoLoginSchema);
    const target = DEMO_PORTAL_MAP[body.portal];

    const user = await prisma.user.findUnique({
      where: { identifier: target.identifier },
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

    if (!user || !user.isActive) {
      throw new ApiError(
        404,
        "DEMO_ACCOUNT_MISSING",
        "Demo account is not seeded in the database"
      );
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
      mustChangePassword: false,
    };

    const token = await createSession(sessionUser);
    const response = NextResponse.json(
      { user: sessionUser, redirectTo: target.redirectTo },
      { status: 200 }
    );
    attachSessionCookie(response, token, req);
    return response;
  } catch (err) {
    return jsonError(err);
  }
}
