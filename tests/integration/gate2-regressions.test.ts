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
import { POST as logoutPost } from "@/app/api/v1/auth/logout/route";
import { POST as attendancePost } from "@/app/api/v1/attendance/route";
import { POST as gradesPost } from "@/app/api/v1/grades/route";
import { PATCH as termsPatch } from "@/app/api/v1/admin/terms/route";
import { PATCH as messageReadPatch } from "@/app/api/v1/messages/[id]/read/route";
import { POST as transferPost } from "@/app/api/v1/admin/students/[id]/transfer/route";

const TEST_SCHOOL_NAME = "__test_gate2_regressions_school__";
const TEST_ACADEMIC_YEAR = "2026-2027";
const TEST_PASS = "Gate2RegressionPass123!";

const RESERVED_IDENTIFIERS = [
  "admin.gate2.adm@ultranote.com",
  "teacher.gate2.prof@ultranote.com",
  "student1.gate2.stu@ultranote.com",
  "student2.gate2.stu@ultranote.com",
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

function emptyJsonContentTypeRequest(
  urlPath: string,
  method: string,
  cookie?: string
): NextRequest {
  const headers = new Headers();
  headers.set("content-type", "application/json");
  if (cookie) {
    headers.set("cookie", cookie);
  }
  return new NextRequest(`http://localhost:3000${urlPath}`, {
    method,
    headers,
  });
}

function multipartRequest(
  urlPath: string,
  method: string,
  cookie?: string
): NextRequest {
  const headers = new Headers();
  headers.set("content-type", "multipart/form-data; boundary=----gate2Test");
  if (cookie) {
    headers.set("cookie", cookie);
  }
  return new NextRequest(`http://localhost:3000${urlPath}`, {
    method,
    headers,
    body: "------gate2Test--\r\n",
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

async function cleanupTestData() {
  const schools = await prisma.school.findMany({
    where: { name: TEST_SCHOOL_NAME },
    select: { id: true },
  });
  const schoolIds = schools.map((s) => s.id);

  if (schoolIds.length > 0) {
    await prisma.messageRead.deleteMany({
      where: { message: { schoolId: { in: schoolIds } } },
    });
    await prisma.message.deleteMany({
      where: { schoolId: { in: schoolIds } },
    });
    await prisma.notification.deleteMany({
      where: { schoolId: { in: schoolIds } },
    });
    await prisma.attendance.deleteMany({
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

describe("Gate 2 regressions: concurrency idempotency & body-less upload guards", () => {
  let schoolId = "";
  let adminCookie = "";
  let teacherCookie = "";
  let student1Cookie = "";
  let student2Cookie = "";

  let teacherId = "";
  let student1Id = "";
  let student2Id = "";

  let classAId = "";
  let classBId = "";
  let classCId = "";
  let slotTeacherId = "";
  let slotAdminId = "";
  let evaluationId = "";
  let directMessageId = "";
  let classBroadcastId = "";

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

    await prisma.term.createMany({
      data: [
        {
          schoolId,
          academicYear: TEST_ACADEMIC_YEAR,
          code: "T1",
          status: "OPEN",
          openedAt: new Date(),
        },
        {
          schoolId,
          academicYear: TEST_ACADEMIC_YEAR,
          code: "T2",
          status: "LOCKED",
        },
        {
          schoolId,
          academicYear: TEST_ACADEMIC_YEAR,
          code: "T3",
          status: "LOCKED",
        },
      ],
    });

    const passwordHash = await hashPassword(TEST_PASS);
    const [admin, teacher, student1, student2] = await Promise.all([
      prisma.user.create({
        data: {
          schoolId,
          role: "ADMIN",
          adminType: "DIRECTION",
          identifier: "admin.gate2.adm@ultranote.com",
          passwordHash,
          firstName: "Admin",
          lastName: "Gate2",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "TEACHER",
          identifier: "teacher.gate2.prof@ultranote.com",
          passwordHash,
          firstName: "Teacher",
          lastName: "Gate2",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "STUDENT",
          identifier: "student1.gate2.stu@ultranote.com",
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
          identifier: "student2.gate2.stu@ultranote.com",
          passwordHash,
          firstName: "Student",
          lastName: "Two",
          mustChangePassword: false,
        },
      }),
    ]);

    teacherId = teacher.id;
    student1Id = student1.id;
    student2Id = student2.id;

    const [classA, classB, classC, subject] = await Promise.all([
      prisma.class.create({
        data: {
          schoolId,
          name: "3AM1-G2",
          level: "3AM",
          academicYear: TEST_ACADEMIC_YEAR,
        },
      }),
      prisma.class.create({
        data: {
          schoolId,
          name: "3AM2-G2",
          level: "3AM",
          academicYear: TEST_ACADEMIC_YEAR,
        },
      }),
      prisma.class.create({
        data: {
          schoolId,
          name: "3AM3-G2",
          level: "3AM",
          academicYear: TEST_ACADEMIC_YEAR,
        },
      }),
      prisma.subject.create({
        data: {
          schoolId,
          nameFr: "Mathématiques G2",
          nameAr: "الرياضيات",
          nameEn: "Mathematics G2",
          defaultCoefficient: 4,
        },
      }),
    ]);

    classAId = classA.id;
    classBId = classB.id;
    classCId = classC.id;

    const csA = await prisma.classSubject.create({
      data: {
        classId: classAId,
        subjectId: subject.id,
        teacherId,
        coefficient: 4,
      },
    });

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
          classId: classAId,
          academicYear: TEST_ACADEMIC_YEAR,
          isActive: true,
        },
      ],
    });

    const [slot1, slot2] = await Promise.all([
      prisma.scheduleSlot.create({
        data: {
          classSubjectId: csA.id,
          dayOfWeek: 0,
          startTime: "08:00",
          endTime: "09:30",
          room: "Salle G2-1",
        },
      }),
      prisma.scheduleSlot.create({
        data: {
          classSubjectId: csA.id,
          dayOfWeek: 1,
          startTime: "08:00",
          endTime: "09:30",
          room: "Salle G2-2",
        },
      }),
    ]);

    slotTeacherId = slot1.id;
    slotAdminId = slot2.id;

    const t1 = await prisma.term.findFirstOrThrow({
      where: { schoolId, academicYear: TEST_ACADEMIC_YEAR, code: "T1" },
    });

    const evaluation = await prisma.evaluation.create({
      data: {
        classSubjectId: csA.id,
        termId: t1.id,
        title: "Devoir Concurrent G2",
        type: "TEST",
        coefficient: 2,
        maxScore: 20,
        date: new Date("2026-10-15T08:00:00.000Z"),
      },
    });
    evaluationId = evaluation.id;

    const [dm, cm] = await Promise.all([
      prisma.message.create({
        data: {
          schoolId,
          senderId: teacherId,
          recipientId: student1Id,
          subject: "Direct G2",
          body: "Message direct",
        },
      }),
      prisma.message.create({
        data: {
          schoolId,
          senderId: teacherId,
          classId: classAId,
          subject: "Broadcast G2",
          body: "Annonce de classe",
        },
      }),
    ]);
    directMessageId = dm.id;
    classBroadcastId = cm.id;

    [adminCookie, teacherCookie, student1Cookie, student2Cookie] =
      await Promise.all([
        loginAs(admin.identifier, TEST_PASS),
        loginAs(teacher.identifier, TEST_PASS),
        loginAs(student1.identifier, TEST_PASS),
        loginAs(student2.identifier, TEST_PASS),
      ]);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  it("handles concurrent POST /api/v1/attendance initial roll-call idempotently (all 201, single DB row)", async () => {
    const teacherResults = await Promise.all([
      attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            scheduleSlotId: slotTeacherId,
            date: "2026-10-20",
            entries: [{ targetUserId: student1Id, status: "ABSENT" }],
          },
          teacherCookie
        )
      ),
      attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            scheduleSlotId: slotTeacherId,
            date: "2026-10-20",
            entries: [{ targetUserId: student1Id, status: "LATE" }],
          },
          teacherCookie
        )
      ),
      attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            scheduleSlotId: slotTeacherId,
            date: "2026-10-20",
            entries: [{ targetUserId: student1Id, status: "PRESENT" }],
          },
          teacherCookie
        )
      ),
    ]);

    expect(teacherResults.map((r) => r.status)).toEqual([201, 201, 201]);

    const teacherRows = await prisma.attendance.findMany({
      where: {
        targetUserId: student1Id,
        scheduleSlotId: slotTeacherId,
        date: new Date("2026-10-20T00:00:00.000Z"),
      },
    });
    expect(teacherRows).toHaveLength(1);

    // Admin slot-scoped student attendance concurrent upsert
    const adminResults = await Promise.all([
      attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            targetUserId: student1Id,
            role: "STUDENT",
            scheduleSlotId: slotAdminId,
            date: "2026-10-21",
            status: "ABSENT",
          },
          adminCookie
        )
      ),
      attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            targetUserId: student1Id,
            role: "STUDENT",
            scheduleSlotId: slotAdminId,
            date: "2026-10-21",
            status: "LATE",
          },
          adminCookie
        )
      ),
    ]);

    expect(adminResults.map((r) => r.status)).toEqual([201, 201]);

    const adminRows = await prisma.attendance.findMany({
      where: {
        targetUserId: student1Id,
        scheduleSlotId: slotAdminId,
        date: new Date("2026-10-21T00:00:00.000Z"),
      },
    });
    expect(adminRows).toHaveLength(1);
  });

  it("handles concurrent POST /api/v1/grades initial grade upsert idempotently (all 200, single DB row)", async () => {
    const results = await Promise.all([
      gradesPost(
        jsonRequest(
          "/api/v1/grades",
          "POST",
          {
            evaluationId,
            entries: [{ studentId: student1Id, score: 15, isAbsent: false }],
          },
          teacherCookie
        )
      ),
      gradesPost(
        jsonRequest(
          "/api/v1/grades",
          "POST",
          {
            evaluationId,
            entries: [{ studentId: student1Id, score: 16.5, isAbsent: false }],
          },
          teacherCookie
        )
      ),
      gradesPost(
        jsonRequest(
          "/api/v1/grades",
          "POST",
          {
            evaluationId,
            entries: [{ studentId: student1Id, score: 17, isAbsent: false }],
          },
          teacherCookie
        )
      ),
    ]);

    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);

    const gradeRows = await prisma.grade.findMany({
      where: {
        evaluationId,
        studentId: student1Id,
      },
    });
    expect(gradeRows).toHaveLength(1);
    expect([15, 16.5, 17]).toContain(gradeRows[0].score);
  });

  it("enforces atomic CAS on concurrent PATCH /api/v1/admin/terms CLOSE (one 200, one 409, single notification set)", async () => {
    const [resA, resB] = await Promise.all([
      termsPatch(
        jsonRequest(
          "/api/v1/admin/terms",
          "PATCH",
          { code: "T1", action: "CLOSE" },
          adminCookie
        )
      ),
      termsPatch(
        jsonRequest(
          "/api/v1/admin/terms",
          "PATCH",
          { code: "T1", action: "CLOSE" },
          adminCookie
        )
      ),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const failedBody =
      resA.status === 409 ? await resA.json() : await resB.json();
    expect(failedBody.error.code).toBe("INVALID_TERM_TRANSITION");

    const terms = await prisma.term.findMany({
      where: { schoolId, academicYear: TEST_ACADEMIC_YEAR },
    });
    expect(terms.find((t) => t.code === "T1")?.status).toBe("CLOSED");
    expect(terms.find((t) => t.code === "T2")?.status).toBe("OPEN");

    const [closedCount, publishedCount, openedCount] = await Promise.all([
      prisma.notification.count({
        where: {
          schoolId,
          targetUserId: student1Id,
          eventType: "TERM_CLOSED",
        },
      }),
      prisma.notification.count({
        where: {
          schoolId,
          targetUserId: student1Id,
          eventType: "RESULTS_PUBLISHED",
        },
      }),
      prisma.notification.count({
        where: {
          schoolId,
          targetUserId: student1Id,
          eventType: "TERM_OPENED",
        },
      }),
    ]);

    expect(closedCount).toBe(1);
    expect(publishedCount).toBe(1);
    expect(openedCount).toBe(1);
  });

  it("rejects upload keys on POST /api/v1/auth/logout and PATCH /api/v1/messages/[id]/read while accepting empty body (200)", async () => {
    // Reject JSON attachment/files payload keys with 400 UPLOADS_DISABLED_V1
    const logoutWithAttachment = await logoutPost(
      jsonRequest(
        "/api/v1/auth/logout",
        "POST",
        { attachment: "x" },
        student1Cookie
      )
    );
    expect(logoutWithAttachment.status).toBe(400);
    expect((await logoutWithAttachment.json()).error.code).toBe(
      "UPLOADS_DISABLED_V1"
    );

    const logoutWithNestedFiles = await logoutPost(
      jsonRequest(
        "/api/v1/auth/logout",
        "POST",
        { meta: { FILES: [] } },
        student1Cookie
      )
    );
    expect(logoutWithNestedFiles.status).toBe(400);
    expect((await logoutWithNestedFiles.json()).error.code).toBe(
      "UPLOADS_DISABLED_V1"
    );

    const readWithAttachment = await messageReadPatch(
      jsonRequest(
        `/api/v1/messages/${directMessageId}/read`,
        "PATCH",
        { attachment: "x" },
        student1Cookie
      ),
      { params: Promise.resolve({ id: directMessageId }) }
    );
    expect(readWithAttachment.status).toBe(400);
    expect((await readWithAttachment.json()).error.code).toBe(
      "UPLOADS_DISABLED_V1"
    );

    const readBroadcastWithDocument = await messageReadPatch(
      jsonRequest(
        `/api/v1/messages/${classBroadcastId}/read`,
        "PATCH",
        { document: "secret.pdf" },
        student2Cookie
      ),
      { params: Promise.resolve({ id: classBroadcastId }) }
    );
    expect(readBroadcastWithDocument.status).toBe(400);
    expect((await readBroadcastWithDocument.json()).error.code).toBe(
      "UPLOADS_DISABLED_V1"
    );

    // Reject multipart/form-data with 415
    const readMultipart = await messageReadPatch(
      multipartRequest(
        `/api/v1/messages/${directMessageId}/read`,
        "PATCH",
        student1Cookie
      ),
      { params: Promise.resolve({ id: directMessageId }) }
    );
    expect(readMultipart.status).toBe(415);

    // Accept empty body (no content-type / empty body with application/json) -> 200
    const logoutEmpty = await logoutPost(
      jsonRequest("/api/v1/auth/logout", "POST", undefined, student1Cookie)
    );
    expect(logoutEmpty.status).toBe(200);

    const logoutEmptyJsonHeader = await logoutPost(
      emptyJsonContentTypeRequest("/api/v1/auth/logout", "POST", student1Cookie)
    );
    expect(logoutEmptyJsonHeader.status).toBe(200);

    const readDirectEmpty = await messageReadPatch(
      jsonRequest(
        `/api/v1/messages/${directMessageId}/read`,
        "PATCH",
        undefined,
        student1Cookie
      ),
      { params: Promise.resolve({ id: directMessageId }) }
    );
    expect(readDirectEmpty.status).toBe(200);
    expect((await readDirectEmpty.json()).isRead).toBe(true);

    const readBroadcastEmpty = await messageReadPatch(
      emptyJsonContentTypeRequest(
        `/api/v1/messages/${classBroadcastId}/read`,
        "PATCH",
        student2Cookie
      ),
      { params: Promise.resolve({ id: classBroadcastId }) }
    );
    expect(readBroadcastEmpty.status).toBe(200);
    expect((await readBroadcastEmpty.json()).isRead).toBe(true);
  });

  it("maintains single active enrollment invariant under concurrent class transfers", async () => {
    const [tr1, tr2] = await Promise.all([
      transferPost(
        jsonRequest(
          `/api/v1/admin/students/${student2Id}/transfer`,
          "POST",
          { targetClassId: classBId },
          adminCookie
        ),
        { params: Promise.resolve({ id: student2Id }) }
      ),
      transferPost(
        jsonRequest(
          `/api/v1/admin/students/${student2Id}/transfer`,
          "POST",
          { targetClassId: classCId },
          adminCookie
        ),
        { params: Promise.resolve({ id: student2Id }) }
      ),
    ]);

    expect([tr1.status, tr2.status].sort((a, b) => a - b)).toEqual([200, 409]);

    const activeEnrollments = await prisma.studentEnrollment.findMany({
      where: {
        studentId: student2Id,
        academicYear: TEST_ACADEMIC_YEAR,
        isActive: true,
      },
    });
    expect(activeEnrollments).toHaveLength(1);
  });
});
