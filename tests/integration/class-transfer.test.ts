import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

await vi.hoisted(async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const dotenv = await import("dotenv");

  const envTestPath = path.resolve(process.cwd(), ".env.test");
  if (!process.env.DATABASE_URL && fs.existsSync(envTestPath)) {
    dotenv.config({ path: envTestPath });
  }
  if (!process.env.JWT_SECRET && fs.existsSync(envTestPath)) {
    const parsed = dotenv.parse(fs.readFileSync(envTestPath, "utf8"));
    if (parsed.JWT_SECRET) {
      process.env.JWT_SECRET = parsed.JWT_SECRET;
    }
  }
});

import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { POST as loginPost } from "@/app/api/v1/auth/login/route";
import {
  DELETE as scheduleDelete,
  GET as scheduleGet,
  POST as schedulePost,
} from "@/app/api/v1/schedule/route";
import { POST as transferPost } from "@/app/api/v1/admin/students/[id]/transfer/route";

const TEST_SCHOOL_NAME = "__test_bloc3_schedule_transfer_school__";
const TEST_ACADEMIC_YEAR = "2026-2027";
const TEST_PASS = "Bloc3TestPass123!";

const RESERVED_IDENTIFIERS = [
  "admin.bloc3.adm@ultranote.com",
  "teacher1.bloc3.prof@ultranote.com",
  "teacher2.bloc3.prof@ultranote.com",
  "student1.bloc3.stu@ultranote.com",
  "student2.bloc3.stu@ultranote.com",
  "unlinked.bloc3.stu@ultranote.com",
  "parent1.bloc3.par@ultranote.com",
];

function jsonRequest(
  urlPath: string,
  method: string,
  body?: unknown,
  cookie?: string
): NextRequest {
  const headers = new Headers();
  if (body !== undefined) {
    headers.set("content-type", "application/json");
  }
  if (cookie) {
    headers.set("cookie", cookie);
  }
  return new NextRequest(`http://localhost:3000${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) {
    throw new Error("Expected Set-Cookie header in response");
  }
  const match = setCookie.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`));
  if (!match) {
    throw new Error(`Expected ${SESSION_COOKIE_NAME} cookie in "${setCookie}"`);
  }
  return `${SESSION_COOKIE_NAME}=${match[1]}`;
}

async function loginAs(identifier: string, password: string): Promise<string> {
  const res = await loginPost(
    jsonRequest("/api/v1/auth/login", "POST", { identifier, password })
  );
  expect(res.status).toBe(200);
  return extractSessionCookie(res);
}

function extractSlots(body: Record<string, unknown>): Array<{
  id: string;
  classSubjectId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string;
}> {
  if (Array.isArray(body.slots)) {
    return body.slots;
  }
  if (Array.isArray(body.scheduleSlots)) {
    return body.scheduleSlots;
  }
  throw new Error(`Expected slots array in response: ${JSON.stringify(body)}`);
}

async function cleanupTestData() {
  const schools = await prisma.school.findMany({
    where: { name: TEST_SCHOOL_NAME },
    select: { id: true },
  });
  const schoolIds = schools.map((s) => s.id);

  if (schoolIds.length > 0) {
    await prisma.notification.deleteMany({
      where: { schoolId: { in: schoolIds } },
    });
    await prisma.grade.deleteMany({
      where: {
        evaluation: {
          classSubject: { class: { schoolId: { in: schoolIds } } },
        },
      },
    });
    await prisma.evaluation.deleteMany({
      where: {
        classSubject: { class: { schoolId: { in: schoolIds } } },
      },
    });
    await prisma.scheduleSlot.deleteMany({
      where: {
        classSubject: { class: { schoolId: { in: schoolIds } } },
      },
    });
    await prisma.classSubject.deleteMany({
      where: { class: { schoolId: { in: schoolIds } } },
    });
    await prisma.studentEnrollment.deleteMany({
      where: { class: { schoolId: { in: schoolIds } } },
    });
    await prisma.parentStudent.deleteMany({
      where: {
        OR: [
          { parent: { schoolId: { in: schoolIds } } },
          { student: { schoolId: { in: schoolIds } } },
        ],
      },
    });
    await prisma.subject.deleteMany({ where: { schoolId: { in: schoolIds } } });
    await prisma.class.deleteMany({ where: { schoolId: { in: schoolIds } } });
    await prisma.term.deleteMany({ where: { schoolId: { in: schoolIds } } });
    await prisma.user.deleteMany({ where: { schoolId: { in: schoolIds } } });
    await prisma.school.deleteMany({ where: { id: { in: schoolIds } } });
  }

  await prisma.user.deleteMany({
    where: { identifier: { in: RESERVED_IDENTIFIERS } },
  });
}

describe("Bloc 3 integration: Sunday-Thursday timetable & mid-year class transfer", () => {
  let schoolId = "";
  let adminId = "";
  let adminCookie = "";
  let teacher1Id = "";
  let teacher1Cookie = "";
  let teacher2Id = "";
  let student1Id = "";
  let student1Cookie = "";
  let student2Id = "";
  let unlinkedStudentId = "";
  let parentCookie = "";

  let classAId = "";
  let classBId = "";
  let mathSubjectId = "";
  let physicsSubjectId = "";
  let csClassATeacher1Id = "";
  let csClassATeacher2Id = "";
  let csClassBTeacher1Id = "";
  let csClassBTeacher2Id = "";

  let termT1Id = "";
  let preTransferEvalId = "";
  let preTransferGradeId = "";

  let createdSlotId = "";
  let classBSlotId = "";

  beforeAll(async () => {
    await cleanupTestData();

    const school = await prisma.school.create({
      data: {
        name: TEST_SCHOOL_NAME,
        type: "PRIVATE",
        academicYear: TEST_ACADEMIC_YEAR,
      },
    });
    schoolId = school.id;

    const termT1 = await prisma.term.create({
      data: {
        schoolId,
        academicYear: TEST_ACADEMIC_YEAR,
        code: "T1",
        status: "OPEN",
        openedAt: new Date(),
      },
    });
    termT1Id = termT1.id;

    const passwordHash = await hashPassword(TEST_PASS);

    const [admin, teacher1, teacher2, student1, student2, unlinkedStudent, parent] =
      await Promise.all([
        prisma.user.create({
          data: {
            schoolId,
            role: "ADMIN",
            adminType: "DIRECTION",
            identifier: "admin.bloc3.adm@ultranote.com",
            passwordHash,
            firstName: "Admin",
            lastName: "Bloc3",
            mustChangePassword: false,
          },
        }),
        prisma.user.create({
          data: {
            schoolId,
            role: "TEACHER",
            identifier: "teacher1.bloc3.prof@ultranote.com",
            passwordHash,
            firstName: "Teacher",
            lastName: "One",
            mustChangePassword: false,
          },
        }),
        prisma.user.create({
          data: {
            schoolId,
            role: "TEACHER",
            identifier: "teacher2.bloc3.prof@ultranote.com",
            passwordHash,
            firstName: "Teacher",
            lastName: "Two",
            mustChangePassword: false,
          },
        }),
        prisma.user.create({
          data: {
            schoolId,
            role: "STUDENT",
            identifier: "student1.bloc3.stu@ultranote.com",
            passwordHash,
            firstName: "Student",
            lastName: "One",
            mustChangePassword: false,
          },
        }),
        prisma.user.create({
          data: {
            schoolId,
            role: "STUDENT",
            identifier: "student2.bloc3.stu@ultranote.com",
            passwordHash,
            firstName: "Student",
            lastName: "Two",
            mustChangePassword: false,
          },
        }),
        prisma.user.create({
          data: {
            schoolId,
            role: "STUDENT",
            identifier: "unlinked.bloc3.stu@ultranote.com",
            passwordHash,
            firstName: "Unlinked",
            lastName: "Student",
            mustChangePassword: false,
          },
        }),
        prisma.user.create({
          data: {
            schoolId,
            role: "PARENT",
            identifier: "parent1.bloc3.par@ultranote.com",
            passwordHash,
            firstName: "Parent",
            lastName: "One",
            mustChangePassword: false,
          },
        }),
      ]);

    adminId = admin.id;
    teacher1Id = teacher1.id;
    teacher2Id = teacher2.id;
    student1Id = student1.id;
    student2Id = student2.id;
    unlinkedStudentId = unlinkedStudent.id;

    const nowMs = Date.now();
    await prisma.parentStudent.createMany({
      data: [
        {
          parentId: parent.id,
          studentId: student1Id,
          createdAt: new Date(nowMs - 1000),
        },
        {
          parentId: parent.id,
          studentId: student2Id,
          createdAt: new Date(nowMs),
        },
      ],
    });

    const [classA, classB] = await Promise.all([
      prisma.class.create({
        data: {
          schoolId,
          name: "3AM1",
          level: "3AM",
          academicYear: TEST_ACADEMIC_YEAR,
        },
      }),
      prisma.class.create({
        data: {
          schoolId,
          name: "3AM2",
          level: "3AM",
          academicYear: TEST_ACADEMIC_YEAR,
        },
      }),
    ]);
    classAId = classA.id;
    classBId = classB.id;

    await prisma.studentEnrollment.createMany({
      data: [
        {
          studentId: student1Id,
          classId: classAId,
          academicYear: TEST_ACADEMIC_YEAR,
          isActive: true,
        },
        {
          studentId: student2Id,
          classId: classBId,
          academicYear: TEST_ACADEMIC_YEAR,
          isActive: true,
        },
        {
          studentId: unlinkedStudentId,
          classId: classBId,
          academicYear: TEST_ACADEMIC_YEAR,
          isActive: true,
        },
      ],
    });

    const [math, physics] = await Promise.all([
      prisma.subject.create({
        data: {
          schoolId,
          nameFr: "Mathématiques",
          nameAr: "الرياضيات",
          nameEn: "Mathematics",
          defaultCoefficient: 4,
        },
      }),
      prisma.subject.create({
        data: {
          schoolId,
          nameFr: "Physique",
          nameAr: "الفيزياء",
          nameEn: "Physics",
          defaultCoefficient: 2,
        },
      }),
    ]);
    mathSubjectId = math.id;
    physicsSubjectId = physics.id;

    const [csAT1, csAT2, csBT1, csBT2] = await Promise.all([
      prisma.classSubject.create({
        data: {
          classId: classAId,
          subjectId: mathSubjectId,
          teacherId: teacher1Id,
          coefficient: 4,
        },
      }),
      prisma.classSubject.create({
        data: {
          classId: classAId,
          subjectId: physicsSubjectId,
          teacherId: teacher2Id,
          coefficient: 2,
        },
      }),
      prisma.classSubject.create({
        data: {
          classId: classBId,
          subjectId: mathSubjectId,
          teacherId: teacher1Id,
          coefficient: 4,
        },
      }),
      prisma.classSubject.create({
        data: {
          classId: classBId,
          subjectId: physicsSubjectId,
          teacherId: teacher2Id,
          coefficient: 2,
        },
      }),
    ]);
    csClassATeacher1Id = csAT1.id;
    csClassATeacher2Id = csAT2.id;
    csClassBTeacher1Id = csBT1.id;
    csClassBTeacher2Id = csBT2.id;

    // Seed an evaluation and pre-existing Grade row for student1 in Class A
    const evaluation = await prisma.evaluation.create({
      data: {
        classSubjectId: csClassATeacher1Id,
        termId: termT1Id,
        title: "Devoir 1",
        type: "TEST",
        coefficient: 1,
        maxScore: 20,
        date: new Date("2026-10-15T08:00:00.000Z"),
      },
    });
    preTransferEvalId = evaluation.id;

    const grade = await prisma.grade.create({
      data: {
        evaluationId: preTransferEvalId,
        studentId: student1Id,
        score: 16.5,
        isAbsent: false,
        comment: "Bon travail",
      },
    });
    preTransferGradeId = grade.id;

    adminCookie = await loginAs(admin.identifier, TEST_PASS);
    teacher1Cookie = await loginAs(teacher1.identifier, TEST_PASS);
    student1Cookie = await loginAs(student1.identifier, TEST_PASS);
    parentCookie = await loginAs(parent.identifier, TEST_PASS);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  it("enforces ADMIN-only POST /api/v1/schedule, rejects weekend days (400), detects overlaps (409), and creates valid Sun-Thu slots (201)", async () => {
    // Unauthenticated -> 401
    const unauthRes = await schedulePost(
      jsonRequest("/api/v1/schedule", "POST", {
        classSubjectId: csClassATeacher1Id,
        dayOfWeek: 0,
        startTime: "08:00",
        endTime: "09:30",
        room: "Salle 1",
      })
    );
    expect(unauthRes.status).toBe(401);

    // TEACHER, STUDENT, PARENT -> 403
    for (const cookie of [teacher1Cookie, student1Cookie, parentCookie]) {
      const forbiddenRes = await schedulePost(
        jsonRequest(
          "/api/v1/schedule",
          "POST",
          {
            classSubjectId: csClassATeacher1Id,
            dayOfWeek: 0,
            startTime: "08:00",
            endTime: "09:30",
            room: "Salle 1",
          },
          cookie
        )
      );
      expect(forbiddenRes.status).toBe(403);
    }

    // ADMIN with Friday (5) or Saturday (6) -> 400
    for (const weekendDay of [5, 6]) {
      const weekendRes = await schedulePost(
        jsonRequest(
          "/api/v1/schedule",
          "POST",
          {
            classSubjectId: csClassATeacher1Id,
            dayOfWeek: weekendDay,
            startTime: "08:00",
            endTime: "09:30",
            room: "Salle 1",
          },
          adminCookie
        )
      );
      expect(weekendRes.status).toBe(400);
    }

    // ADMIN creates valid Sunday (0) slot in Class A with Teacher 1 -> 201
    const validRes = await schedulePost(
      jsonRequest(
        "/api/v1/schedule",
        "POST",
        {
          classSubjectId: csClassATeacher1Id,
          dayOfWeek: 0,
          startTime: "08:00",
          endTime: "09:30",
          room: "Salle 101",
        },
        adminCookie
      )
    );
    expect(validRes.status).toBe(201);
    const validBody = await validRes.json();
    const createdSlot = validBody.slot ?? validBody.scheduleSlot ?? validBody;
    expect(createdSlot.id).toBeTruthy();
    expect(createdSlot.dayOfWeek).toBe(0);
    createdSlotId = createdSlot.id;

    // Teacher overlap (Teacher 1 in Class B at overlapping 09:00-10:30) -> 409
    const teacherOverlap = await schedulePost(
      jsonRequest(
        "/api/v1/schedule",
        "POST",
        {
          classSubjectId: csClassBTeacher1Id,
          dayOfWeek: 0,
          startTime: "09:00",
          endTime: "10:30",
          room: "Salle 202",
        },
        adminCookie
      )
    );
    expect(teacherOverlap.status).toBe(409);

    // Room overlap (Teacher 2 in Class B using case/space variant of "Salle 101") -> 409
    const roomOverlap = await schedulePost(
      jsonRequest(
        "/api/v1/schedule",
        "POST",
        {
          classSubjectId: csClassBTeacher2Id,
          dayOfWeek: 0,
          startTime: "08:30",
          endTime: "09:15",
          room: "  salle 101 ",
        },
        adminCookie
      )
    );
    expect(roomOverlap.status).toBe(409);

    // Class overlap (Teacher 2 in Class A at overlapping 08:15-09:15) -> 409
    const classOverlap = await schedulePost(
      jsonRequest(
        "/api/v1/schedule",
        "POST",
        {
          classSubjectId: csClassATeacher2Id,
          dayOfWeek: 0,
          startTime: "08:15",
          endTime: "09:15",
          room: "Labo Physique",
        },
        adminCookie
      )
    );
    expect(classOverlap.status).toBe(409);

    // Back-to-back in Class A (09:30-11:00) -> 201
    const backToBackRes = await schedulePost(
      jsonRequest(
        "/api/v1/schedule",
        "POST",
        {
          classSubjectId: csClassATeacher2Id,
          dayOfWeek: 0,
          startTime: "09:30",
          endTime: "11:00",
          room: "Labo Physique",
        },
        adminCookie
      )
    );
    expect(backToBackRes.status).toBe(201);

    // Non-overlapping slot in Class B (Tuesday, Teacher 2) -> 201
    const classBRes = await schedulePost(
      jsonRequest(
        "/api/v1/schedule",
        "POST",
        {
          classSubjectId: csClassBTeacher2Id,
          dayOfWeek: 2,
          startTime: "10:00",
          endTime: "11:30",
          room: "Salle 202",
        },
        adminCookie
      )
    );
    expect(classBRes.status).toBe(201);
    const classBBody = await classBRes.json();
    const slotB = classBBody.slot ?? classBBody.scheduleSlot ?? classBBody;
    classBSlotId = slotB.id;
  });

  it("filters GET /api/v1/schedule correctly for STUDENT, PARENT, TEACHER, and ADMIN", async () => {
    // STUDENT sees only active class (Class A) slots
    const studentRes = await scheduleGet(
      jsonRequest("/api/v1/schedule", "GET", undefined, student1Cookie)
    );
    expect(studentRes.status).toBe(200);
    const studentSlots = extractSlots(await studentRes.json());
    expect(studentSlots.map((s) => s.classSubjectId).sort()).toEqual(
      [csClassATeacher1Id, csClassATeacher2Id].sort()
    );

    // PARENT defaults to first linked child (student1 in Class A)
    const parentDefaultRes = await scheduleGet(
      jsonRequest("/api/v1/schedule", "GET", undefined, parentCookie)
    );
    expect(parentDefaultRes.status).toBe(200);
    const parentDefaultSlots = extractSlots(await parentDefaultRes.json());
    expect(parentDefaultSlots.length).toBe(2);
    expect(
      parentDefaultSlots.every((s) =>
        [csClassATeacher1Id, csClassATeacher2Id].includes(s.classSubjectId)
      )
    ).toBe(true);

    // PARENT with explicit ?studentId=student2Id sees Class B slots
    const parentChild2Res = await scheduleGet(
      jsonRequest(
        `/api/v1/schedule?studentId=${student2Id}`,
        "GET",
        undefined,
        parentCookie
      )
    );
    expect(parentChild2Res.status).toBe(200);
    const parentChild2Slots = extractSlots(await parentChild2Res.json());
    expect(parentChild2Slots.map((s) => s.id)).toEqual([classBSlotId]);

    // PARENT requesting unlinked child -> 403
    const parentForbiddenRes = await scheduleGet(
      jsonRequest(
        `/api/v1/schedule?studentId=${unlinkedStudentId}`,
        "GET",
        undefined,
        parentCookie
      )
    );
    expect(parentForbiddenRes.status).toBe(403);

    // TEACHER sees only own slots (Teacher 1 -> csClassATeacher1Id)
    const teacherRes = await scheduleGet(
      jsonRequest("/api/v1/schedule", "GET", undefined, teacher1Cookie)
    );
    expect(teacherRes.status).toBe(200);
    const teacherSlots = extractSlots(await teacherRes.json());
    expect(teacherSlots.map((s) => s.id)).toEqual([createdSlotId]);

    // ADMIN sees all 3 school slots and can filter by ?classId= / ?teacherId=
    const adminAllRes = await scheduleGet(
      jsonRequest("/api/v1/schedule", "GET", undefined, adminCookie)
    );
    expect(adminAllRes.status).toBe(200);
    expect(extractSlots(await adminAllRes.json())).toHaveLength(3);

    const adminFilteredRes = await scheduleGet(
      jsonRequest(
        `/api/v1/schedule?classId=${classBId}`,
        "GET",
        undefined,
        adminCookie
      )
    );
    expect(adminFilteredRes.status).toBe(200);
    expect(extractSlots(await adminFilteredRes.json()).map((s) => s.id)).toEqual([
      classBSlotId,
    ]);
  });

  it("enforces ADMIN-only DELETE /api/v1/schedule?id=... and removes the slot", async () => {
    // Non-admins -> 403
    for (const cookie of [teacher1Cookie, student1Cookie, parentCookie]) {
      const res = await scheduleDelete(
        jsonRequest(
          `/api/v1/schedule?id=${createdSlotId}`,
          "DELETE",
          undefined,
          cookie
        )
      );
      expect(res.status).toBe(403);
    }

    // Missing id -> 400
    const missingIdRes = await scheduleDelete(
      jsonRequest("/api/v1/schedule", "DELETE", undefined, adminCookie)
    );
    expect(missingIdRes.status).toBe(400);

    // Admin deletes createdSlotId -> 200
    const deleteRes = await scheduleDelete(
      jsonRequest(
        `/api/v1/schedule?id=${createdSlotId}`,
        "DELETE",
        undefined,
        adminCookie
      )
    );
    expect(deleteRes.status).toBe(200);

    const deletedInDb = await prisma.scheduleSlot.findUnique({
      where: { id: createdSlotId },
    });
    expect(deletedInDb).toBeNull();
  });

  it("transfers student with pre-existing grades from Class A to Class B, preserves grades, notifies student, and returns 409 on duplicate transfer", async () => {
    // Unauthenticated -> 401
    const unauthRes = await transferPost(
      jsonRequest(`/api/v1/admin/students/${student1Id}/transfer`, "POST", {
        targetClassId: classBId,
      }),
      { params: Promise.resolve({ id: student1Id }) }
    );
    expect(unauthRes.status).toBe(401);

    // Non-admins -> 403
    for (const cookie of [teacher1Cookie, student1Cookie, parentCookie]) {
      const forbiddenRes = await transferPost(
        jsonRequest(
          `/api/v1/admin/students/${student1Id}/transfer`,
          "POST",
          { targetClassId: classBId },
          cookie
        ),
        { params: Promise.resolve({ id: student1Id }) }
      );
      expect(forbiddenRes.status).toBe(403);
    }

    // Admin transfers student1 from Class A -> Class B -> 200
    const transferRes = await transferPost(
      jsonRequest(
        `/api/v1/admin/students/${student1Id}/transfer`,
        "POST",
        { targetClassId: classBId },
        adminCookie
      ),
      { params: Promise.resolve({ id: student1Id }) }
    );
    expect(transferRes.status).toBe(200);
    const transferBody = await transferRes.json();
    expect(transferBody.enrollment).toBeDefined();
    expect(transferBody.enrollment.studentId).toBe(student1Id);
    expect(transferBody.enrollment.classId).toBe(classBId);
    expect(transferBody.enrollment.isActive).toBe(true);

    // Prior Class A enrollment is deactivated with non-null endDate
    const enrollments = await prisma.studentEnrollment.findMany({
      where: { studentId: student1Id, academicYear: TEST_ACADEMIC_YEAR },
      orderBy: { createdAt: "asc" },
    });
    expect(enrollments).toHaveLength(2);

    const oldEnrollment = enrollments.find((e) => e.classId === classAId);
    const newEnrollment = enrollments.find((e) => e.classId === classBId);
    expect(oldEnrollment?.isActive).toBe(false);
    expect(oldEnrollment?.endDate).not.toBeNull();
    expect(newEnrollment?.isActive).toBe(true);
    expect(newEnrollment?.endDate).toBeNull();

    // Student's pre-existing Grade row remains intact in DB
    const preservedGrade = await prisma.grade.findUnique({
      where: { id: preTransferGradeId },
    });
    expect(preservedGrade).not.toBeNull();
    expect(preservedGrade?.studentId).toBe(student1Id);
    expect(preservedGrade?.evaluationId).toBe(preTransferEvalId);
    expect(preservedGrade?.score).toBe(16.5);

    // Notification with eventType === "CLASS_TRANSFERRED" created for studentId
    const notifications = await prisma.notification.findMany({
      where: {
        schoolId,
        targetUserId: student1Id,
        eventType: "CLASS_TRANSFERRED",
      },
    });
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.payload).toMatchObject({
      fromClassId: classAId,
      toClassId: classBId,
      transferredBy: adminId,
    });

    // Student's GET /api/v1/schedule now reflects Class B's schedule
    const postTransferScheduleRes = await scheduleGet(
      jsonRequest("/api/v1/schedule", "GET", undefined, student1Cookie)
    );
    expect(postTransferScheduleRes.status).toBe(200);
    const postTransferSlots = extractSlots(await postTransferScheduleRes.json());
    expect(postTransferSlots.map((s) => s.id)).toEqual([classBSlotId]);

    // Transferring again to the same active Class B -> 409
    const duplicateTransferRes = await transferPost(
      jsonRequest(
        `/api/v1/admin/students/${student1Id}/transfer`,
        "POST",
        { targetClassId: classBId },
        adminCookie
      ),
      { params: Promise.resolve({ id: student1Id }) }
    );
    expect(duplicateTransferRes.status).toBe(409);
  });
});
