import type { StudentEnrollment } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/auth/rbac";

export async function transferStudentClass(
  studentId: string,
  targetClassId: string,
  adminId: string
): Promise<StudentEnrollment> {
  return prisma.$transaction(async (tx) => {
    const [student, targetClass] = await Promise.all([
      tx.user.findUnique({
        where: { id: studentId },
        select: {
          id: true,
          schoolId: true,
          role: true,
        },
      }),
      tx.class.findUnique({
        where: { id: targetClassId },
        select: {
          id: true,
          schoolId: true,
          name: true,
          academicYear: true,
        },
      }),
    ]);

    if (!student || student.role !== "STUDENT") {
      throw new ApiError(404, "NOT_FOUND", "Student not found");
    }

    if (!targetClass) {
      throw new ApiError(404, "NOT_FOUND", "Target class not found");
    }

    if (student.schoolId !== targetClass.schoolId) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Cannot transfer student across different schools"
      );
    }

    const activeEnrollment = await tx.studentEnrollment.findFirst({
      where: {
        studentId,
        academicYear: targetClass.academicYear,
        isActive: true,
      },
      select: {
        id: true,
        classId: true,
      },
    });

    if (activeEnrollment && activeEnrollment.classId === targetClassId) {
      throw new ApiError(
        409,
        "ALREADY_IN_CLASS",
        "Student is already actively enrolled in the target class"
      );
    }

    const now = new Date();
    const fromClassId = activeEnrollment?.classId ?? null;

    if (activeEnrollment) {
      await tx.studentEnrollment.update({
        where: { id: activeEnrollment.id },
        data: {
          isActive: false,
          endDate: now,
        },
      });
    }

    const enrollment = await tx.studentEnrollment.create({
      data: {
        studentId,
        classId: targetClassId,
        academicYear: targetClass.academicYear,
        startDate: now,
        isActive: true,
      },
    });

    await tx.notification.create({
      data: {
        schoolId: targetClass.schoolId,
        targetUserId: studentId,
        eventType: "CLASS_TRANSFERRED",
        titleKey: "notifications.classTransferred",
        payload: {
          fromClassId,
          toClassId: targetClassId,
          toClassName: targetClass.name,
          transferredBy: adminId,
        },
      },
    });

    return enrollment;
  });
}
