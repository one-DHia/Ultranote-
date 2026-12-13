import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";
import { transferStudentClass } from "@/lib/classes/transfer";

const transferStudentSchema = z.object({
  targetClassId: z.string().trim().min(1),
});

interface TransferRouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: Request, context: TransferRouteContext) {
  try {
    const session = await requireSession(req, ["ADMIN"]);
    const { id } = await context.params;
    const body = await parseJsonBodyNoUploads(req, transferStudentSchema);

    const [student, targetClass] = await Promise.all([
      prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          schoolId: true,
          role: true,
        },
      }),
      prisma.class.findUnique({
        where: { id: body.targetClassId },
        select: {
          id: true,
          schoolId: true,
        },
      }),
    ]);

    if (!student || student.role !== "STUDENT") {
      throw new ApiError(404, "NOT_FOUND", "Student not found");
    }

    if (!targetClass) {
      throw new ApiError(404, "NOT_FOUND", "Target class not found");
    }

    if (
      student.schoolId !== session.schoolId ||
      targetClass.schoolId !== session.schoolId
    ) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Cannot transfer students across different schools"
      );
    }

    const enrollment = await transferStudentClass(
      id,
      body.targetClassId,
      session.id
    );

    return NextResponse.json({ enrollment }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}
