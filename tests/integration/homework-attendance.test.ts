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
  DELETE as homeworkDelete,
  GET as homeworkGet,
  PATCH as homeworkPatch,
  POST as homeworkPost,
} from "@/app/api/v1/homework/route";
import {
  GET as attendanceGet,
  POST as attendancePost,
} from "@/app/api/v1/attendance/route";
import { PATCH as justifyPatch } from "@/app/api/v1/attendance/[id]/justify/route";

const TEST_SCHOOL_NAME = "__test_bloc5_homework_attendance_school__";
const OTHER_SCHOOL_NAME = "__test_bloc5_homework_attendance_other_school__";
const TEST_ACADEMIC_YEAR = "2026-2027";
const TEST_PASS = "Bloc5TestPass123!";

const RESERVED_IDENTIFIERS = [
  "direction.bloc5.adm@ultranote.com",
  "viescolaire.bloc5.adm@ultranote.com",
  "other.viescolaire.bloc5.adm@ultranote.com",
  "teacher1.bloc5.prof@ultranote.com",
  "teacher2.bloc5.prof@ultranote.com",
  "student1.bloc5.stu@ultranote.com",
  "student2.bloc5.stu@ultranote.com",
  "unlinked.bloc5.stu@ultranote.com",
  "parent1.bloc5.par@ultranote.com",
  "otherparent.bloc5.par@ultranote.com",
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

function multipartRequest(
  urlPath: string,
  method: string,
  cookie?: string
): NextRequest {
  const headers = new Headers();
  headers.set("content-type", "multipart/form-data; boundary=----ultranoteTest");
  if (cookie) {
    headers.set("cookie", cookie);
  }
  return new NextRequest(`http://localhost:3000${urlPath}`, {
    method,
    headers,
    body: "------ultranoteTest--\r\n",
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

interface HomeworkItem {
  id: string;
  classSubjectId: string;
  title: string;
  description: string;
  dueDate: string;
}

function extractHomeworkItem(body: Record<string, unknown>): HomeworkItem {
  if (body.homework && typeof body.homework === "object" && !Array.isArray(body.homework)) {
    return body.homework as HomeworkItem;
  }
  if (typeof body.id === "string") {
    return body as unknown as HomeworkItem;
  }
  throw new Error(`Expected homework object in response: ${JSON.stringify(body)}`);
}

function extractHomeworkList(body: Record<string, unknown>): HomeworkItem[] {
  if (Array.isArray(body.homework)) {
    return body.homework as HomeworkItem[];
  }
  if (Array.isArray(body.homeworks)) {
    return body.homeworks as HomeworkItem[];
  }
  if (Array.isArray(body.items)) {
    return body.items as HomeworkItem[];
  }
  throw new Error(`Expected homework list in response: ${JSON.stringify(body)}`);
}

interface AttendanceRecord {
  id: string;
  schoolId?: string;
  targetUserId: string;
  role: "STUDENT" | "TEACHER";
  scheduleSlotId: string | null;
  date: string;
  status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED";
  justificationNote?: string | null;
  recordedById?: string;
  justifiedById?: string | null;
  justifiedAt?: string | null;
}

function extractAttendanceRecord(body: Record<string, unknown>): AttendanceRecord {
  if (
    body.attendance &&
    typeof body.attendance === "object" &&
    !Array.isArray(body.attendance)
  ) {
    return body.attendance as AttendanceRecord;
  }
  if (body.record && typeof body.record === "object" && !Array.isArray(body.record)) {
    return body.record as AttendanceRecord;
  }
  if (typeof body.id === "string") {
    return body as unknown as AttendanceRecord;
  }
  throw new Error(`Expected attendance object in response: ${JSON.stringify(body)}`);
}

function extractAttendanceList(body: Record<string, unknown>): AttendanceRecord[] {
  if (Array.isArray(body.attendances)) {
    return body.attendances as AttendanceRecord[];
  }
  if (Array.isArray(body.attendance)) {
    return body.attendance as AttendanceRecord[];
  }
  if (Array.isArray(body.records)) {
    return body.records as AttendanceRecord[];
  }
  throw new Error(`Expected attendance list in response: ${JSON.stringify(body)}`);
}

async function cleanupTestData() {
  const schools = await prisma.school.findMany({
    where: { name: { in: [TEST_SCHOOL_NAME, OTHER_SCHOOL_NAME] } },
    select: { id: true },
  });
  const schoolIds = schools.map((s) => s.id);

  if (schoolIds.length > 0) {
    await prisma.notification.deleteMany({
      where: { schoolId: { in: schoolIds } },
    });
    await prisma.attendance.deleteMany({
      where: { schoolId: { in: schoolIds } },
    });
    await prisma.homework.deleteMany({
      where: {
        classSubject: { class: { schoolId: { in: schoolIds } } },
      },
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

describe("Bloc 5 integration: Homework & Attendance with VIE_SCOLAIRE-only justifications", () => {
  let schoolId = "";
  let otherSchoolId = "";

  let directionId = "";
  let directionCookie = "";
  let vieScolaireId = "";
  let vieScolaireCookie = "";
  let otherVieScolaireCookie = "";

  let teacher1Id = "";
  let teacher1Cookie = "";
  let teacher2Id = "";
  let teacher2Cookie = "";

  let student1Id = "";
  let student1Cookie = "";
  let student2Id = "";
  let unlinkedStudentId = "";

  let parent1Id = "";
  let parent1Cookie = "";
  let otherParentId = "";

  let classAId = "";
  let classBId = "";
  let csClassAMathId = "";
  let csClassBPhysicsId = "";
  let slotClassAMathId = "";
  let slotClassBPhysicsId = "";

  let homework1Id = "";
  let homework2Id = "";

  let student1AbsentAttendanceId = "";
  let unlinkedPresentAttendanceId = "";

  beforeAll(async () => {
    await cleanupTestData();

    const [school, otherSchool] = await Promise.all([
      prisma.school.create({
        data: {
          name: TEST_SCHOOL_NAME,
          type: "PRIVATE",
          academicYear: TEST_ACADEMIC_YEAR,
        },
      }),
      prisma.school.create({
        data: {
          name: OTHER_SCHOOL_NAME,
          type: "PUBLIC",
          academicYear: TEST_ACADEMIC_YEAR,
        },
      }),
    ]);

    schoolId = school.id;
    otherSchoolId = otherSchool.id;

    const passwordHash = await hashPassword(TEST_PASS);

    const [
      directionAdmin,
      vieScolaireAdmin,
      otherVieScolaireAdmin,
      teacher1,
      teacher2,
      student1,
      student2,
      unlinkedStudent,
      parent1,
      otherParent,
    ] = await Promise.all([
      prisma.user.create({
        data: {
          schoolId,
          role: "ADMIN",
          adminType: "DIRECTION",
          identifier: "direction.bloc5.adm@ultranote.com",
          passwordHash,
          firstName: "Direction",
          lastName: "Bloc5",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "ADMIN",
          adminType: "VIE_SCOLAIRE",
          identifier: "viescolaire.bloc5.adm@ultranote.com",
          passwordHash,
          firstName: "VieScolaire",
          lastName: "Bloc5",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId: otherSchoolId,
          role: "ADMIN",
          adminType: "VIE_SCOLAIRE",
          identifier: "other.viescolaire.bloc5.adm@ultranote.com",
          passwordHash,
          firstName: "OtherVie",
          lastName: "Bloc5",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "TEACHER",
          identifier: "teacher1.bloc5.prof@ultranote.com",
          passwordHash,
          firstName: "Teacher",
          lastName: "Math",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "TEACHER",
          identifier: "teacher2.bloc5.prof@ultranote.com",
          passwordHash,
          firstName: "Teacher",
          lastName: "Physics",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "STUDENT",
          identifier: "student1.bloc5.stu@ultranote.com",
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
          identifier: "student2.bloc5.stu@ultranote.com",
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
          identifier: "unlinked.bloc5.stu@ultranote.com",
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
          identifier: "parent1.bloc5.par@ultranote.com",
          passwordHash,
          firstName: "Parent",
          lastName: "One",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "PARENT",
          identifier: "otherparent.bloc5.par@ultranote.com",
          passwordHash,
          firstName: "Other",
          lastName: "Parent",
          mustChangePassword: false,
        },
      }),
    ]);

    directionId = directionAdmin.id;
    vieScolaireId = vieScolaireAdmin.id;
    teacher1Id = teacher1.id;
    teacher2Id = teacher2.id;
    student1Id = student1.id;
    student2Id = student2.id;
    unlinkedStudentId = unlinkedStudent.id;
    parent1Id = parent1.id;
    otherParentId = otherParent.id;

    // Distinct createdAt timestamps so student1 is unambiguously first linked child
    const nowMs = Date.now();
    await prisma.parentStudent.createMany({
      data: [
        {
          parentId: parent1Id,
          studentId: student1Id,
          createdAt: new Date(nowMs - 1000),
        },
        {
          parentId: parent1Id,
          studentId: student2Id,
          createdAt: new Date(nowMs),
        },
        {
          parentId: otherParentId,
          studentId: unlinkedStudentId,
          createdAt: new Date(nowMs),
        },
      ],
    });

    const [classA, classB, mathSubject, physicsSubject] = await Promise.all([
      prisma.class.create({
        data: {
          schoolId,
          name: "3AM1-B5",
          level: "3AM",
          academicYear: TEST_ACADEMIC_YEAR,
        },
      }),
      prisma.class.create({
        data: {
          schoolId,
          name: "3AM2-B5",
          level: "3AM",
          academicYear: TEST_ACADEMIC_YEAR,
        },
      }),
      prisma.subject.create({
        data: {
          schoolId,
          nameFr: "Mathématiques B5",
          nameAr: "الرياضيات ب5",
          nameEn: "Mathematics B5",
          defaultCoefficient: 4,
        },
      }),
      prisma.subject.create({
        data: {
          schoolId,
          nameFr: "Physique B5",
          nameAr: "الفيزياء ب5",
          nameEn: "Physics B5",
          defaultCoefficient: 2,
        },
      }),
    ]);

    classAId = classA.id;
    classBId = classB.id;

    const [csClassAMath, csClassBPhysics] = await Promise.all([
      prisma.classSubject.create({
        data: {
          classId: classAId,
          subjectId: mathSubject.id,
          teacherId: teacher1Id,
          coefficient: 4,
        },
      }),
      prisma.classSubject.create({
        data: {
          classId: classBId,
          subjectId: physicsSubject.id,
          teacherId: teacher2Id,
          coefficient: 2,
        },
      }),
    ]);

    csClassAMathId = csClassAMath.id;
    csClassBPhysicsId = csClassBPhysics.id;

    await prisma.studentEnrollment.createMany({
      data: [
        {
          studentId: student1Id,
          classId: classBId,
          academicYear: TEST_ACADEMIC_YEAR,
          startDate: new Date("2026-09-01T00:00:00.000Z"),
          endDate: new Date("2026-09-15T00:00:00.000Z"),
          isActive: false,
        },
        {
          studentId: student1Id,
          classId: classAId,
          academicYear: TEST_ACADEMIC_YEAR,
          isActive: true,
        },
        {
          studentId: unlinkedStudentId,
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
      ],
    });

    const [slotA, slotB] = await Promise.all([
      prisma.scheduleSlot.create({
        data: {
          classSubjectId: csClassAMathId,
          dayOfWeek: 0, // Sunday
          startTime: "08:00",
          endTime: "09:30",
          room: "Salle 101",
        },
      }),
      prisma.scheduleSlot.create({
        data: {
          classSubjectId: csClassBPhysicsId,
          dayOfWeek: 1, // Monday
          startTime: "10:00",
          endTime: "11:30",
          room: "Labo 202",
        },
      }),
    ]);

    slotClassAMathId = slotA.id;
    slotClassBPhysicsId = slotB.id;

    [
      directionCookie,
      vieScolaireCookie,
      otherVieScolaireCookie,
      teacher1Cookie,
      teacher2Cookie,
      student1Cookie,
      parent1Cookie,
    ] = await Promise.all([
      loginAs("direction.bloc5.adm@ultranote.com", TEST_PASS),
      loginAs("viescolaire.bloc5.adm@ultranote.com", TEST_PASS),
      loginAs("other.viescolaire.bloc5.adm@ultranote.com", TEST_PASS),
      loginAs("teacher1.bloc5.prof@ultranote.com", TEST_PASS),
      loginAs("teacher2.bloc5.prof@ultranote.com", TEST_PASS),
      loginAs("student1.bloc5.stu@ultranote.com", TEST_PASS),
      loginAs("parent1.bloc5.par@ultranote.com", TEST_PASS),
    ]);
  });

  afterAll(async () => {
    await cleanupTestData();
  });

  describe("1. Homework RBAC, Scoping & No-Upload Guards (/api/v1/homework)", () => {
    it("rejects unauthenticated requests with 401", async () => {
      expect(
        (await homeworkGet(jsonRequest("/api/v1/homework", "GET"))).status
      ).toBe(401);
      expect(
        (
          await homeworkPost(
            jsonRequest("/api/v1/homework", "POST", {
              classSubjectId: csClassAMathId,
              title: "Unauth",
              description: "Test",
              dueDate: "2026-11-01T08:00:00.000Z",
            })
          )
        ).status
      ).toBe(401);
      expect(
        (
          await homeworkPatch(
            jsonRequest("/api/v1/homework?id=missing", "PATCH", {
              title: "Unauth",
            })
          )
        ).status
      ).toBe(401);
      expect(
        (
          await homeworkDelete(
            jsonRequest("/api/v1/homework?id=missing", "DELETE")
          )
        ).status
      ).toBe(401);
    });

    it("allows assigned TEACHER to create (201) and blocks unassigned TEACHER, ADMIN, STUDENT, and PARENT (403)", async () => {
      const validPayload = {
        classSubjectId: csClassAMathId,
        title: "Exercices d'algèbre ch. 2",
        description: "Résoudre les exercices 1 à 5 page 42.",
        dueDate: "2026-11-05T08:00:00.000Z",
      };

      // Disallowed actors on csClassAMathId
      for (const cookie of [
        teacher2Cookie,
        directionCookie,
        vieScolaireCookie,
        student1Cookie,
        parent1Cookie,
      ]) {
        const res = await homeworkPost(
          jsonRequest("/api/v1/homework", "POST", validPayload, cookie)
        );
        expect(res.status).toBe(403);
      }

      // Assigned teacher1 creates homework -> 201
      const createRes1 = await homeworkPost(
        jsonRequest("/api/v1/homework", "POST", validPayload, teacher1Cookie)
      );
      expect(createRes1.status).toBe(201);
      const hw1 = extractHomeworkItem(await createRes1.json());
      expect(hw1.id).toBeTruthy();
      expect(hw1.classSubjectId).toBe(csClassAMathId);
      expect(hw1.title).toBe(validPayload.title);
      homework1Id = hw1.id;

      // Teacher2 creates homework on own ClassSubject (Class B Physics) -> 201
      const createRes2 = await homeworkPost(
        jsonRequest(
          "/api/v1/homework",
          "POST",
          {
            classSubjectId: csClassBPhysicsId,
            title: "TP Optique géométrique",
            description: "Préparer le compte-rendu de la séance.",
            dueDate: "2026-11-08T08:00:00.000Z",
          },
          teacher2Cookie
        )
      );
      expect(createRes2.status).toBe(201);
      homework2Id = extractHomeworkItem(await createRes2.json()).id;
    });

    it("rejects upload payloads (attachment JSON key -> 400, multipart/form-data -> 415)", async () => {
      const jsonUploadRes = await homeworkPost(
        jsonRequest(
          "/api/v1/homework",
          "POST",
          {
            classSubjectId: csClassAMathId,
            title: "With attachment",
            description: "Should fail",
            dueDate: "2026-11-09T08:00:00.000Z",
            attachment: { filename: "cours.pdf", base64: "JVBERi0=" },
          },
          teacher1Cookie
        )
      );
      expect(jsonUploadRes.status).toBe(400);

      const multipartRes = await homeworkPost(
        multipartRequest("/api/v1/homework", "POST", teacher1Cookie)
      );
      expect(multipartRes.status).toBe(415);
    });

    it("enforces TEACHER-only PATCH & DELETE on own ClassSubject homework", async () => {
      // Missing id -> 400
      expect(
        (
          await homeworkPatch(
            jsonRequest(
              "/api/v1/homework",
              "PATCH",
              { title: "No ID" },
              teacher1Cookie
            )
          )
        ).status
      ).toBe(400);

      expect(
        (
          await homeworkDelete(
            jsonRequest("/api/v1/homework", "DELETE", undefined, teacher1Cookie)
          )
        ).status
      ).toBe(400);

      // Non-existent id -> 404
      expect(
        (
          await homeworkPatch(
            jsonRequest(
              "/api/v1/homework?id=nonexistent_hw_id",
              "PATCH",
              { title: "Missing" },
              teacher1Cookie
            )
          )
        ).status
      ).toBe(404);

      // Unassigned teacher2, DIRECTION, VIE_SCOLAIRE, STUDENT, PARENT -> 403 on PATCH and DELETE
      for (const cookie of [
        teacher2Cookie,
        directionCookie,
        vieScolaireCookie,
        student1Cookie,
        parent1Cookie,
      ]) {
        const patchRes = await homeworkPatch(
          jsonRequest(
            `/api/v1/homework?id=${homework1Id}`,
            "PATCH",
            { title: "Hijacked" },
            cookie
          )
        );
        expect(patchRes.status).toBe(403);

        const delRes = await homeworkDelete(
          jsonRequest(
            `/api/v1/homework?id=${homework1Id}`,
            "DELETE",
            undefined,
            cookie
          )
        );
        expect(delRes.status).toBe(403);
      }

      // Assigned teacher1 updates own homework -> 200
      const updateRes = await homeworkPatch(
        jsonRequest(
          `/api/v1/homework?id=${homework1Id}`,
          "PATCH",
          {
            title: "Exercices d'algèbre ch. 2 (révisé)",
            description: "Résoudre les exercices 1 à 6 page 42.",
          },
          teacher1Cookie
        )
      );
      expect(updateRes.status).toBe(200);
      const updatedHw = extractHomeworkItem(await updateRes.json());
      expect(updatedHw.title).toBe("Exercices d'algèbre ch. 2 (révisé)");

      const dbHw = await prisma.homework.findUnique({
        where: { id: homework1Id },
      });
      expect(dbHw?.title).toBe("Exercices d'algèbre ch. 2 (révisé)");
    });

    it("scopes GET /api/v1/homework properly for STUDENT, PARENT, TEACHER, and ADMIN", async () => {
      // STUDENT (student1 in Class A) sees Class A homework only
      const studentRes = await homeworkGet(
        jsonRequest("/api/v1/homework", "GET", undefined, student1Cookie)
      );
      expect(studentRes.status).toBe(200);
      const studentList = extractHomeworkList(await studentRes.json());
      expect(studentList.map((h) => h.id)).toEqual([homework1Id]);

      // PARENT defaults to first linked child (student1 -> Class A)
      const parentDefaultRes = await homeworkGet(
        jsonRequest("/api/v1/homework", "GET", undefined, parent1Cookie)
      );
      expect(parentDefaultRes.status).toBe(200);
      expect(
        extractHomeworkList(await parentDefaultRes.json()).map((h) => h.id)
      ).toEqual([homework1Id]);

      // PARENT with ?studentId=student2Id sees Class B homework
      const parentChild2Res = await homeworkGet(
        jsonRequest(
          `/api/v1/homework?studentId=${student2Id}`,
          "GET",
          undefined,
          parent1Cookie
        )
      );
      expect(parentChild2Res.status).toBe(200);
      expect(
        extractHomeworkList(await parentChild2Res.json()).map((h) => h.id)
      ).toEqual([homework2Id]);

      // PARENT requesting unlinked student -> 403
      const parentUnlinkedRes = await homeworkGet(
        jsonRequest(
          `/api/v1/homework?studentId=${unlinkedStudentId}`,
          "GET",
          undefined,
          parent1Cookie
        )
      );
      expect(parentUnlinkedRes.status).toBe(403);

      // TEACHER1 sees only own ClassSubject homework
      const teacher1Res = await homeworkGet(
        jsonRequest("/api/v1/homework", "GET", undefined, teacher1Cookie)
      );
      expect(teacher1Res.status).toBe(200);
      expect(
        extractHomeworkList(await teacher1Res.json()).map((h) => h.id)
      ).toEqual([homework1Id]);

      // ADMIN (DIRECTION & VIE_SCOLAIRE) read-only access to all school homework
      for (const adminCookie of [directionCookie, vieScolaireCookie]) {
        const adminRes = await homeworkGet(
          jsonRequest("/api/v1/homework", "GET", undefined, adminCookie)
        );
        expect(adminRes.status).toBe(200);
        const ids = extractHomeworkList(await adminRes.json()).map((h) => h.id);
        expect(ids).toContain(homework1Id);
        expect(ids).toContain(homework2Id);
      }
    });

    it("allows assigned TEACHER to delete own homework (200) and removes DB row", async () => {
      const delRes = await homeworkDelete(
        jsonRequest(
          `/api/v1/homework?id=${homework1Id}`,
          "DELETE",
          undefined,
          teacher1Cookie
        )
      );
      expect(delRes.status).toBe(200);

      const dbDeleted = await prisma.homework.findUnique({
        where: { id: homework1Id },
      });
      expect(dbDeleted).toBeNull();
    });
  });

  describe("2. Attendance Roll-Call, Idempotent Upsert & Teacher Absences (/api/v1/attendance)", () => {
    it("rejects unauthenticated GET/POST /api/v1/attendance with 401", async () => {
      expect(
        (await attendanceGet(jsonRequest("/api/v1/attendance", "GET"))).status
      ).toBe(401);
      expect(
        (
          await attendancePost(
            jsonRequest("/api/v1/attendance", "POST", {
              targetUserId: student1Id,
              role: "STUDENT",
              scheduleSlotId: slotClassAMathId,
              date: "2026-10-12",
              status: "ABSENT",
            })
          )
        ).status
      ).toBe(401);
    });

    it("records student roll-call (PRESENT, ABSENT, LATE) on own slot and idempotently upserts without duplicates", async () => {
      // Teacher1 records ABSENT for student1 on slotClassAMathId (non-midnight timestamp normalizes to UTC midnight)
      const absentRes = await attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            targetUserId: student1Id,
            role: "STUDENT",
            scheduleSlotId: slotClassAMathId,
            date: "2026-10-12T13:45:00.000Z",
            status: "ABSENT",
          },
          teacher1Cookie
        )
      );
      expect([200, 201]).toContain(absentRes.status);
      const absentRec = extractAttendanceRecord(await absentRes.json());
      expect(absentRec.status).toBe("ABSENT");
      expect(absentRec.targetUserId).toBe(student1Id);
      expect(absentRec.scheduleSlotId).toBe(slotClassAMathId);
      expect(new Date(absentRec.date).toISOString()).toBe(
        "2026-10-12T00:00:00.000Z"
      );

      // Repeat roll-call for same (targetUserId, scheduleSlotId, date) with LATE -> idempotent upsert
      const lateRes = await attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            targetUserId: student1Id,
            role: "STUDENT",
            scheduleSlotId: slotClassAMathId,
            date: "2026-10-12",
            status: "LATE",
          },
          teacher1Cookie
        )
      );
      expect([200, 201]).toContain(lateRes.status);
      const lateRec = extractAttendanceRecord(await lateRes.json());
      expect(lateRec.id).toBe(absentRec.id);
      expect(lateRec.status).toBe("LATE");

      // Update back to ABSENT so justify tests operate on an ABSENT row
      const reAbsentRes = await attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            targetUserId: student1Id,
            role: "STUDENT",
            scheduleSlotId: slotClassAMathId,
            date: "2026-10-12T00:00:00.000Z",
            status: "ABSENT",
          },
          teacher1Cookie
        )
      );
      expect([200, 201]).toContain(reAbsentRes.status);
      student1AbsentAttendanceId = extractAttendanceRecord(
        await reAbsentRes.json()
      ).id;

      const matchingRows = await prisma.attendance.count({
        where: {
          targetUserId: student1Id,
          scheduleSlotId: slotClassAMathId,
          date: new Date("2026-10-12T00:00:00.000Z"),
        },
      });
      expect(matchingRows).toBe(1);

      // Record PRESENT for unlinkedStudent on slotClassAMathId (used later to test justify rejection on PRESENT)
      const presentRes = await attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            targetUserId: unlinkedStudentId,
            role: "STUDENT",
            scheduleSlotId: slotClassAMathId,
            date: "2026-10-12",
            status: "PRESENT",
          },
          teacher1Cookie
        )
      );
      expect([200, 201]).toContain(presentRes.status);
      const presentRec = extractAttendanceRecord(await presentRes.json());
      expect(presentRec.status).toBe("PRESENT");
      unlinkedPresentAttendanceId = presentRec.id;

      // Teacher2 records ABSENT for student2 on slotClassBPhysicsId (for GET scoping tests)
      const student2AbsentRes = await attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            targetUserId: student2Id,
            role: "STUDENT",
            scheduleSlotId: slotClassBPhysicsId,
            date: "2026-10-13",
            status: "ABSENT",
          },
          teacher2Cookie
        )
      );
      expect([200, 201]).toContain(student2AbsentRes.status);
    });

    it("blocks TEACHER on another teacher's slot (403), EXCUSED status (403), TEACHER role (403), STUDENT/PARENT (403), and upload payloads", async () => {
      // Teacher1 on Teacher2's slot -> 403
      const wrongSlotRes = await attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            targetUserId: student2Id,
            role: "STUDENT",
            scheduleSlotId: slotClassBPhysicsId,
            date: "2026-10-13",
            status: "ABSENT",
          },
          teacher1Cookie
        )
      );
      expect(wrongSlotRes.status).toBe(403);

      // Teacher1 attempting EXCUSED status -> 403
      const excusedByTeacherRes = await attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            targetUserId: student1Id,
            role: "STUDENT",
            scheduleSlotId: slotClassAMathId,
            date: "2026-10-14",
            status: "EXCUSED",
          },
          teacher1Cookie
        )
      );
      expect(excusedByTeacherRes.status).toBe(403);

      // Teacher1 attempting role: "TEACHER" -> 403
      const teacherRoleByTeacherRes = await attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            targetUserId: teacher2Id,
            role: "TEACHER",
            date: "2026-10-14",
            status: "ABSENT",
          },
          teacher1Cookie
        )
      );
      expect(teacherRoleByTeacherRes.status).toBe(403);

      // STUDENT and PARENT cannot record attendance -> 403
      for (const cookie of [student1Cookie, parent1Cookie]) {
        const res = await attendancePost(
          jsonRequest(
            "/api/v1/attendance",
            "POST",
            {
              targetUserId: student1Id,
              role: "STUDENT",
              scheduleSlotId: slotClassAMathId,
              date: "2026-10-14",
              status: "PRESENT",
            },
            cookie
          )
        );
        expect(res.status).toBe(403);
      }

      // Upload rejection
      const jsonUploadRes = await attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            targetUserId: student1Id,
            role: "STUDENT",
            scheduleSlotId: slotClassAMathId,
            date: "2026-10-14",
            status: "ABSENT",
            attachment: "note.pdf",
          },
          teacher1Cookie
        )
      );
      expect(jsonUploadRes.status).toBe(400);

      const multipartRes = await attendancePost(
        multipartRequest("/api/v1/attendance", "POST", teacher1Cookie)
      );
      expect(multipartRes.status).toBe(415);
    });

    it("allows ADMIN to record teacher absence (role: TEACHER, status: ABSENT -> 201)", async () => {
      const res = await attendancePost(
        jsonRequest(
          "/api/v1/attendance",
          "POST",
          {
            targetUserId: teacher1Id,
            role: "TEACHER",
            date: "2026-10-13",
            status: "ABSENT",
          },
          directionCookie
        )
      );
      expect(res.status).toBe(201);
      const rec = extractAttendanceRecord(await res.json());
      expect(rec.targetUserId).toBe(teacher1Id);
      expect(rec.role).toBe("TEACHER");
      expect(rec.status).toBe("ABSENT");
      expect(rec.scheduleSlotId).toBeNull();
      expect(new Date(rec.date).toISOString()).toBe("2026-10-13T00:00:00.000Z");

      const dbRow = await prisma.attendance.findUnique({ where: { id: rec.id } });
      expect(dbRow?.recordedById).toBe(directionId);
    });

    it("scopes GET /api/v1/attendance correctly for STUDENT, PARENT, TEACHER, and ADMIN", async () => {
      // STUDENT sees only own attendance
      const studentRes = await attendanceGet(
        jsonRequest("/api/v1/attendance", "GET", undefined, student1Cookie)
      );
      expect(studentRes.status).toBe(200);
      const studentList = extractAttendanceList(await studentRes.json());
      expect(studentList.length).toBeGreaterThanOrEqual(1);
      expect(studentList.every((r) => r.targetUserId === student1Id)).toBe(true);

      // STUDENT requesting another student -> 403
      const studentOtherRes = await attendanceGet(
        jsonRequest(
          `/api/v1/attendance?studentId=${student2Id}`,
          "GET",
          undefined,
          student1Cookie
        )
      );
      expect(studentOtherRes.status).toBe(403);

      // PARENT defaults to first linked child (student1)
      const parentDefaultRes = await attendanceGet(
        jsonRequest("/api/v1/attendance", "GET", undefined, parent1Cookie)
      );
      expect(parentDefaultRes.status).toBe(200);
      const parentDefaultList = extractAttendanceList(
        await parentDefaultRes.json()
      );
      expect(parentDefaultList.length).toBeGreaterThanOrEqual(1);
      expect(
        parentDefaultList.every((r) => r.targetUserId === student1Id)
      ).toBe(true);

      // PARENT with ?studentId=student2Id sees student2 attendance
      const parentChild2Res = await attendanceGet(
        jsonRequest(
          `/api/v1/attendance?studentId=${student2Id}`,
          "GET",
          undefined,
          parent1Cookie
        )
      );
      expect(parentChild2Res.status).toBe(200);
      const parentChild2List = extractAttendanceList(
        await parentChild2Res.json()
      );
      expect(parentChild2List.length).toBeGreaterThanOrEqual(1);
      expect(
        parentChild2List.every((r) => r.targetUserId === student2Id)
      ).toBe(true);

      // PARENT requesting unlinked student -> 403
      const parentUnlinkedRes = await attendanceGet(
        jsonRequest(
          `/api/v1/attendance?studentId=${unlinkedStudentId}`,
          "GET",
          undefined,
          parent1Cookie
        )
      );
      expect(parentUnlinkedRes.status).toBe(403);

      // TEACHER1 sees own ScheduleSlot roll-calls + own teacher absences (NOT Teacher2's slot roll-calls)
      const teacher1Res = await attendanceGet(
        jsonRequest("/api/v1/attendance", "GET", undefined, teacher1Cookie)
      );
      expect(teacher1Res.status).toBe(200);
      const teacher1List = extractAttendanceList(await teacher1Res.json());
      expect(
        teacher1List.some(
          (r) =>
            r.role === "STUDENT" &&
            r.scheduleSlotId === slotClassAMathId &&
            r.targetUserId === student1Id
        )
      ).toBe(true);
      expect(
        teacher1List.some(
          (r) => r.role === "TEACHER" && r.targetUserId === teacher1Id
        )
      ).toBe(true);
      expect(
        teacher1List.some((r) => r.scheduleSlotId === slotClassBPhysicsId)
      ).toBe(false);

      // ADMIN sees all student & teacher attendance records in the school
      const adminRes = await attendanceGet(
        jsonRequest("/api/v1/attendance", "GET", undefined, vieScolaireCookie)
      );
      expect(adminRes.status).toBe(200);
      const adminList = extractAttendanceList(await adminRes.json());
      expect(adminList.some((r) => r.targetUserId === student1Id)).toBe(true);
      expect(adminList.some((r) => r.targetUserId === student2Id)).toBe(true);
      expect(
        adminList.some(
          (r) => r.role === "TEACHER" && r.targetUserId === teacher1Id
        )
      ).toBe(true);
    });
  });

  describe("3. Justifications (PATCH /api/v1/attendance/[id]/justify) — VIE_SCOLAIRE ONLY", () => {
    it("rejects unauthenticated requests with 401", async () => {
      const res = await justifyPatch(
        jsonRequest(
          `/api/v1/attendance/${student1AbsentAttendanceId}/justify`,
          "PATCH",
          { justificationNote: "Unauth" }
        ),
        { params: Promise.resolve({ id: student1AbsentAttendanceId }) }
      );
      expect(res.status).toBe(401);
    });

    it("strictly returns 403 Forbidden for STUDENT, PARENT, TEACHER, and ADMIN (DIRECTION)", async () => {
      for (const cookie of [
        student1Cookie,
        parent1Cookie,
        teacher1Cookie,
        teacher2Cookie,
        directionCookie,
      ]) {
        const res = await justifyPatch(
          jsonRequest(
            `/api/v1/attendance/${student1AbsentAttendanceId}/justify`,
            "PATCH",
            { justificationNote: "Tentative non autorisée" },
            cookie
          ),
          { params: Promise.resolve({ id: student1AbsentAttendanceId }) }
        );
        expect(res.status).toBe(403);
      }

      // Cross-school VIE_SCOLAIRE -> 403
      const crossSchoolRes = await justifyPatch(
        jsonRequest(
          `/api/v1/attendance/${student1AbsentAttendanceId}/justify`,
          "PATCH",
          { justificationNote: "Cross school" },
          otherVieScolaireCookie
        ),
        { params: Promise.resolve({ id: student1AbsentAttendanceId }) }
      );
      expect(crossSchoolRes.status).toBe(403);

      // Attendance row remains ABSENT and unjustified
      const dbRow = await prisma.attendance.findUnique({
        where: { id: student1AbsentAttendanceId },
      });
      expect(dbRow?.status).toBe("ABSENT");
      expect(dbRow?.justifiedById).toBeNull();
    });

    it("rejects justifying a PRESENT attendance row (400/409), missing record (404), empty note (400), and upload payloads", async () => {
      // Non-existent attendance id -> 404
      const notFoundRes = await justifyPatch(
        jsonRequest(
          "/api/v1/attendance/nonexistent_attendance_id/justify",
          "PATCH",
          { justificationNote: "Certificat" },
          vieScolaireCookie
        ),
        { params: Promise.resolve({ id: "nonexistent_attendance_id" }) }
      );
      expect(notFoundRes.status).toBe(404);

      // Justifying a PRESENT attendance row -> 400 or 409
      const presentRes = await justifyPatch(
        jsonRequest(
          `/api/v1/attendance/${unlinkedPresentAttendanceId}/justify`,
          "PATCH",
          { justificationNote: "Ne devrait pas passer" },
          vieScolaireCookie
        ),
        { params: Promise.resolve({ id: unlinkedPresentAttendanceId }) }
      );
      expect([400, 409]).toContain(presentRes.status);

      // Empty justificationNote -> 400
      const emptyNoteRes = await justifyPatch(
        jsonRequest(
          `/api/v1/attendance/${student1AbsentAttendanceId}/justify`,
          "PATCH",
          { justificationNote: "   " },
          vieScolaireCookie
        ),
        { params: Promise.resolve({ id: student1AbsentAttendanceId }) }
      );
      expect(emptyNoteRes.status).toBe(400);

      // Upload rejection
      const jsonUploadRes = await justifyPatch(
        jsonRequest(
          `/api/v1/attendance/${student1AbsentAttendanceId}/justify`,
          "PATCH",
          { justificationNote: "Certificat", attachment: "certificat.jpg" },
          vieScolaireCookie
        ),
        { params: Promise.resolve({ id: student1AbsentAttendanceId }) }
      );
      expect(jsonUploadRes.status).toBe(400);

      const multipartRes = await justifyPatch(
        multipartRequest(
          `/api/v1/attendance/${student1AbsentAttendanceId}/justify`,
          "PATCH",
          vieScolaireCookie
        ),
        { params: Promise.resolve({ id: student1AbsentAttendanceId }) }
      );
      expect(multipartRes.status).toBe(415);
    });

    it("allows ADMIN (VIE_SCOLAIRE) to justify an ABSENT row (200), sets EXCUSED + justifiedById, and notifies BOTH student and linked parent(s)", async () => {
      const note = "Certificat médical visé par la vie scolaire";
      const res = await justifyPatch(
        jsonRequest(
          `/api/v1/attendance/${student1AbsentAttendanceId}/justify`,
          "PATCH",
          { justificationNote: note },
          vieScolaireCookie
        ),
        { params: Promise.resolve({ id: student1AbsentAttendanceId }) }
      );
      expect(res.status).toBe(200);

      const updated = extractAttendanceRecord(await res.json());
      expect(updated.status).toBe("EXCUSED");
      expect(updated.justificationNote).toBe(note);
      expect(updated.justifiedById).toBe(vieScolaireId);
      expect(updated.justifiedAt).toBeTruthy();

      const dbRow = await prisma.attendance.findUnique({
        where: { id: student1AbsentAttendanceId },
      });
      expect(dbRow?.status).toBe("EXCUSED");
      expect(dbRow?.justificationNote).toBe(note);
      expect(dbRow?.justifiedById).toBe(vieScolaireId);
      expect(dbRow?.justifiedAt).not.toBeNull();

      const notifications = await prisma.notification.findMany({
        where: {
          schoolId,
          eventType: "ABSENCE_JUSTIFIED",
        },
      });
      const targetUserIds = notifications.map((n) => n.targetUserId);
      expect(targetUserIds).toContain(student1Id);
      expect(targetUserIds).toContain(parent1Id);
      expect(targetUserIds).not.toContain(otherParentId);
      expect(targetUserIds).not.toContain(student2Id);
    });
  });
});
