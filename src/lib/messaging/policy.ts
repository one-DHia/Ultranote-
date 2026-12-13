import type { AdminType, Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth/session";

export type RecipientTarget =
  | {
      kind: "USER";
      user: {
        id: string;
        schoolId: string;
        role: Role;
        adminType: AdminType | null;
      };
    }
  | {
      kind: "CLASS";
      classId: string;
      schoolId: string;
    };

export interface MessagingPolicyContext {
  senderTeacherClassIds?: ReadonlySet<string>;
  senderStudentClassIds?: ReadonlySet<string>;
  senderParentChildClassIds?: ReadonlySet<string>;
  targetTeacherClassIds?: ReadonlySet<string>;
  targetStudentClassIds?: ReadonlySet<string>;
  targetParentChildClassIds?: ReadonlySet<string>;
}

export interface AllowedUserRecipient {
  id: string;
  firstName: string;
  lastName: string;
  identifier: string;
  role: Role;
  adminType: AdminType | null;
}

export interface AllowedClassRecipient {
  id: string;
  name: string;
  level: string;
  academicYear: string;
}

export interface AllowedRecipients {
  users: AllowedUserRecipient[];
  classes: AllowedClassRecipient[];
}

function setsIntersect(
  a?: ReadonlySet<string>,
  b?: ReadonlySet<string>
): boolean {
  if (!a || !b || a.size === 0 || b.size === 0) return false;
  for (const item of a) {
    if (b.has(item)) return true;
  }
  return false;
}

export function evaluateMessagingPolicy(
  sender: Pick<SessionUser, "id" | "schoolId" | "role" | "adminType">,
  target: RecipientTarget,
  ctx: MessagingPolicyContext
): boolean {
  const targetSchoolId =
    target.kind === "USER" ? target.user.schoolId : target.schoolId;

  if (sender.schoolId !== targetSchoolId) {
    return false;
  }

  if (sender.role === "ADMIN") {
    return true;
  }

  if (sender.role === "TEACHER") {
    if (target.kind === "CLASS") {
      return Boolean(ctx.senderTeacherClassIds?.has(target.classId));
    }

    switch (target.user.role) {
      case "ADMIN":
      case "TEACHER":
        return true;
      case "STUDENT":
        return setsIntersect(
          ctx.senderTeacherClassIds,
          ctx.targetStudentClassIds
        );
      case "PARENT":
        return setsIntersect(
          ctx.senderTeacherClassIds,
          ctx.targetParentChildClassIds
        );
    }
  }

  if (sender.role === "STUDENT") {
    if (target.kind === "CLASS") {
      return false;
    }

    switch (target.user.role) {
      case "STUDENT":
      case "PARENT":
        return false;
      case "ADMIN":
        return target.user.adminType === "VIE_SCOLAIRE";
      case "TEACHER":
        return setsIntersect(
          ctx.senderStudentClassIds,
          ctx.targetTeacherClassIds
        );
    }
  }

  if (sender.role === "PARENT") {
    if (target.kind === "CLASS") {
      return false;
    }

    switch (target.user.role) {
      case "STUDENT":
      case "PARENT":
        return false;
      case "ADMIN":
        return target.user.adminType === "VIE_SCOLAIRE";
      case "TEACHER":
        return setsIntersect(
          ctx.senderParentChildClassIds,
          ctx.targetTeacherClassIds
        );
    }
  }

  return false;
}

async function getTeacherClassIds(
  teacherId: string,
  schoolId: string
): Promise<Set<string>> {
  const rows = await prisma.classSubject.findMany({
    where: {
      teacherId,
      class: { schoolId },
    },
    select: { classId: true },
  });
  return new Set(rows.map((r) => r.classId));
}

async function getStudentActiveClassIds(
  studentId: string,
  schoolId: string
): Promise<Set<string>> {
  const rows = await prisma.studentEnrollment.findMany({
    where: {
      studentId,
      isActive: true,
      class: { schoolId },
    },
    select: { classId: true },
  });
  return new Set(rows.map((r) => r.classId));
}

async function getParentChildActiveClassIds(
  parentId: string,
  schoolId: string
): Promise<Set<string>> {
  const rows = await prisma.parentStudent.findMany({
    where: {
      parentId,
      student: {
        schoolId,
        role: "STUDENT",
        isActive: true,
      },
    },
    select: {
      student: {
        select: {
          enrollments: {
            where: {
              isActive: true,
              class: { schoolId },
            },
            select: { classId: true },
          },
        },
      },
    },
  });

  const classIds = new Set<string>();
  for (const row of rows) {
    for (const enr of row.student.enrollments) {
      classIds.add(enr.classId);
    }
  }
  return classIds;
}

export async function canSendMessage(
  sender: Pick<SessionUser, "id" | "schoolId" | "role" | "adminType">,
  target: RecipientTarget
): Promise<boolean> {
  const targetSchoolId =
    target.kind === "USER" ? target.user.schoolId : target.schoolId;

  if (sender.schoolId !== targetSchoolId) {
    return false;
  }

  if (sender.role === "ADMIN") {
    return true;
  }

  if (target.kind === "CLASS") {
    if (sender.role !== "TEACHER") {
      return false;
    }
    const senderTeacherClassIds = await getTeacherClassIds(
      sender.id,
      sender.schoolId
    );
    return evaluateMessagingPolicy(sender, target, { senderTeacherClassIds });
  }

  // target.kind === "USER"
  if (sender.role === "TEACHER") {
    if (target.user.role === "ADMIN" || target.user.role === "TEACHER") {
      return true;
    }
    const [senderTeacherClassIds, targetClassIds] = await Promise.all([
      getTeacherClassIds(sender.id, sender.schoolId),
      target.user.role === "STUDENT"
        ? getStudentActiveClassIds(target.user.id, sender.schoolId)
        : getParentChildActiveClassIds(target.user.id, sender.schoolId),
    ]);

    return evaluateMessagingPolicy(sender, target, {
      senderTeacherClassIds,
      ...(target.user.role === "STUDENT"
        ? { targetStudentClassIds: targetClassIds }
        : { targetParentChildClassIds: targetClassIds }),
    });
  }

  if (sender.role === "STUDENT") {
    if (target.user.role === "STUDENT" || target.user.role === "PARENT") {
      return false;
    }
    if (target.user.role === "ADMIN") {
      return evaluateMessagingPolicy(sender, target, {});
    }
    const [senderStudentClassIds, targetTeacherClassIds] = await Promise.all([
      getStudentActiveClassIds(sender.id, sender.schoolId),
      getTeacherClassIds(target.user.id, sender.schoolId),
    ]);
    return evaluateMessagingPolicy(sender, target, {
      senderStudentClassIds,
      targetTeacherClassIds,
    });
  }

  if (sender.role === "PARENT") {
    if (target.user.role === "STUDENT" || target.user.role === "PARENT") {
      return false;
    }
    if (target.user.role === "ADMIN") {
      return evaluateMessagingPolicy(sender, target, {});
    }
    const [senderParentChildClassIds, targetTeacherClassIds] = await Promise.all([
      getParentChildActiveClassIds(sender.id, sender.schoolId),
      getTeacherClassIds(target.user.id, sender.schoolId),
    ]);
    return evaluateMessagingPolicy(sender, target, {
      senderParentChildClassIds,
      targetTeacherClassIds,
    });
  }

  return false;
}

export async function getReadableClassIdsForUser(
  user: Pick<SessionUser, "id" | "schoolId" | "role">
): Promise<string[]> {
  if (user.role === "ADMIN") {
    const classes = await prisma.class.findMany({
      where: { schoolId: user.schoolId },
      select: { id: true },
    });
    return classes.map((c) => c.id);
  }

  if (user.role === "TEACHER") {
    return Array.from(await getTeacherClassIds(user.id, user.schoolId));
  }

  if (user.role === "STUDENT") {
    return Array.from(await getStudentActiveClassIds(user.id, user.schoolId));
  }

  if (user.role === "PARENT") {
    return Array.from(await getParentChildActiveClassIds(user.id, user.schoolId));
  }

  return [];
}

export async function canUserReadClassMessage(
  user: Pick<SessionUser, "id" | "schoolId" | "role">,
  classId: string
): Promise<boolean> {
  if (user.role === "ADMIN") {
    const cls = await prisma.class.findFirst({
      where: { id: classId, schoolId: user.schoolId },
      select: { id: true },
    });
    return Boolean(cls);
  }

  if (user.role === "TEACHER") {
    const cs = await prisma.classSubject.findFirst({
      where: {
        teacherId: user.id,
        classId,
        class: { schoolId: user.schoolId },
      },
      select: { id: true },
    });
    return Boolean(cs);
  }

  if (user.role === "STUDENT") {
    const enr = await prisma.studentEnrollment.findFirst({
      where: {
        studentId: user.id,
        classId,
        isActive: true,
        class: { schoolId: user.schoolId },
      },
      select: { id: true },
    });
    return Boolean(enr);
  }

  if (user.role === "PARENT") {
    const link = await prisma.parentStudent.findFirst({
      where: {
        parentId: user.id,
        student: {
          schoolId: user.schoolId,
          role: "STUDENT",
          isActive: true,
          enrollments: {
            some: {
              classId,
              isActive: true,
              class: { schoolId: user.schoolId },
            },
          },
        },
      },
      select: { id: true },
    });
    return Boolean(link);
  }

  return false;
}

export async function getAllowedRecipientsForUser(
  sender: Pick<SessionUser, "id" | "schoolId" | "role" | "adminType">
): Promise<AllowedRecipients> {
  const [schoolUsers, schoolClasses, classSubjects, activeEnrollments, parentLinks] =
    await Promise.all([
      prisma.user.findMany({
        where: {
          schoolId: sender.schoolId,
          isActive: true,
          id: { not: sender.id },
        },
        orderBy: [{ role: "asc" }, { lastName: "asc" }, { firstName: "asc" }],
        select: {
          id: true,
          schoolId: true,
          role: true,
          adminType: true,
          firstName: true,
          lastName: true,
          identifier: true,
        },
      }),
      prisma.class.findMany({
        where: { schoolId: sender.schoolId },
        orderBy: [{ level: "asc" }, { name: "asc" }],
        select: {
          id: true,
          schoolId: true,
          name: true,
          level: true,
          academicYear: true,
        },
      }),
      prisma.classSubject.findMany({
        where: { class: { schoolId: sender.schoolId } },
        select: { teacherId: true, classId: true },
      }),
      prisma.studentEnrollment.findMany({
        where: {
          isActive: true,
          class: { schoolId: sender.schoolId },
        },
        select: { studentId: true, classId: true },
      }),
      prisma.parentStudent.findMany({
        where: {
          parent: { schoolId: sender.schoolId, isActive: true },
          student: { schoolId: sender.schoolId, isActive: true },
        },
        select: { parentId: true, studentId: true },
      }),
    ]);

  const teacherClassesMap = new Map<string, Set<string>>();
  for (const cs of classSubjects) {
    let set = teacherClassesMap.get(cs.teacherId);
    if (!set) {
      set = new Set<string>();
      teacherClassesMap.set(cs.teacherId, set);
    }
    set.add(cs.classId);
  }

  const studentClassesMap = new Map<string, Set<string>>();
  for (const enr of activeEnrollments) {
    let set = studentClassesMap.get(enr.studentId);
    if (!set) {
      set = new Set<string>();
      studentClassesMap.set(enr.studentId, set);
    }
    set.add(enr.classId);
  }

  const parentChildClassesMap = new Map<string, Set<string>>();
  for (const link of parentLinks) {
    const childClasses = studentClassesMap.get(link.studentId);
    if (!childClasses || childClasses.size === 0) continue;
    let set = parentChildClassesMap.get(link.parentId);
    if (!set) {
      set = new Set<string>();
      parentChildClassesMap.set(link.parentId, set);
    }
    for (const cid of childClasses) {
      set.add(cid);
    }
  }

  const senderTeacherClassIds = teacherClassesMap.get(sender.id);
  const senderStudentClassIds = studentClassesMap.get(sender.id);
  const senderParentChildClassIds = parentChildClassesMap.get(sender.id);

  const users: AllowedUserRecipient[] = [];
  for (const u of schoolUsers) {
    const allowed = evaluateMessagingPolicy(
      sender,
      {
        kind: "USER",
        user: {
          id: u.id,
          schoolId: u.schoolId,
          role: u.role,
          adminType: u.adminType,
        },
      },
      {
        senderTeacherClassIds,
        senderStudentClassIds,
        senderParentChildClassIds,
        targetTeacherClassIds: teacherClassesMap.get(u.id),
        targetStudentClassIds: studentClassesMap.get(u.id),
        targetParentChildClassIds: parentChildClassesMap.get(u.id),
      }
    );

    if (allowed) {
      users.push({
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        identifier: u.identifier,
        role: u.role,
        adminType: u.adminType,
      });
    }
  }

  const classes: AllowedClassRecipient[] = [];
  for (const c of schoolClasses) {
    const allowed = evaluateMessagingPolicy(
      sender,
      {
        kind: "CLASS",
        classId: c.id,
        schoolId: c.schoolId,
      },
      {
        senderTeacherClassIds,
      }
    );
    if (allowed) {
      classes.push({
        id: c.id,
        name: c.name,
        level: c.level,
        academicYear: c.academicYear,
      });
    }
  }

  return { users, classes };
}
