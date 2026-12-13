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
import { GET as messagesGet, POST as messagesPost } from "@/app/api/v1/messages/route";
import { PATCH as messageReadPatch } from "@/app/api/v1/messages/[id]/read/route";
import {
  GET as notificationsGet,
  PATCH as notificationsPatch,
} from "@/app/api/v1/notifications/route";

const TEST_SCHOOL_NAME = "__test_bloc6_messaging_school__";
const OTHER_SCHOOL_NAME = "__test_bloc6_messaging_other_school__";
const TEST_ACADEMIC_YEAR = "2026-2027";
const TEST_PASS = "Bloc6TestPass123!";

const RESERVED_IDENTIFIERS = [
  "direction.bloc6.adm@ultranote.com",
  "viescolaire.bloc6.adm@ultranote.com",
  "other.viescolaire.bloc6.adm@ultranote.com",
  "teacher1.bloc6.prof@ultranote.com",
  "teacher2.bloc6.prof@ultranote.com",
  "other.teacher.bloc6.prof@ultranote.com",
  "student1.bloc6.stu@ultranote.com",
  "student2.bloc6.stu@ultranote.com",
  "student3.bloc6.stu@ultranote.com",
  "parent1.bloc6.par@ultranote.com",
  "parent2.bloc6.par@ultranote.com",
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

function binaryRequest(
  urlPath: string,
  method: string,
  contentType: string,
  cookie?: string
): NextRequest {
  const headers = new Headers();
  headers.set("content-type", contentType);
  if (cookie) {
    headers.set("cookie", cookie);
  }
  return new NextRequest(`http://localhost:3000${urlPath}`, {
    method,
    headers,
    body:
      contentType.includes("multipart/form-data")
        ? "------ultranoteTest--\r\n"
        : "binary-bytes",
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
    where: { name: { in: [TEST_SCHOOL_NAME, OTHER_SCHOOL_NAME] } },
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
    await prisma.user.deleteMany({ where: { schoolId: { in: schoolIds } } });
    await prisma.school.deleteMany({ where: { id: { in: schoolIds } } });
  }

  await prisma.user.deleteMany({
    where: { identifier: { in: RESERVED_IDENTIFIERS } },
  });
}

interface InboxMessageItem {
  id: string;
  senderId: string;
  recipientId: string | null;
  classId: string | null;
  subject: string;
  body: string;
  readAt: string | null;
  isRead: boolean;
}

interface MessagesResponseBody {
  inbox: InboxMessageItem[];
  sent: InboxMessageItem[];
  unreadCount: number;
  allowedRecipients: {
    users: Array<{ id: string; role: string; adminType: string | null }>;
    classes: Array<{ id: string; name: string }>;
  };
}

describe("Bloc 6 integration: Text-only internal mail, per-user read tracking & notifications", () => {
  let schoolId = "";
  let otherSchoolId = "";

  let directionId = "";
  let directionCookie = "";
  let vieScolaireId = "";
  let vieScolaireCookie = "";
  let otherVieScolaireId = "";
  let otherVieScolaireCookie = "";

  let teacher1Id = "";
  let teacher1Cookie = "";
  let teacher2Id = "";
  let teacher2Cookie = "";
  let otherTeacherId = "";

  let student1Id = "";
  let student1Cookie = "";
  let student2Id = "";
  let student2Cookie = "";
  let student3Id = "";
  let student3Cookie = "";

  let parent1Id = "";
  let parent1Cookie = "";
  let parent2Id = "";
  let parent2Cookie = "";

  let classAId = "";
  let classBId = "";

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
      direction,
      vieScolaire,
      otherVieScolaire,
      teacher1,
      teacher2,
      otherTeacher,
      student1,
      student2,
      student3,
      parent1,
      parent2,
    ] = await Promise.all([
      prisma.user.create({
        data: {
          schoolId,
          role: "ADMIN",
          adminType: "DIRECTION",
          identifier: "direction.bloc6.adm@ultranote.com",
          passwordHash,
          firstName: "Direction",
          lastName: "Bloc6",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "ADMIN",
          adminType: "VIE_SCOLAIRE",
          identifier: "viescolaire.bloc6.adm@ultranote.com",
          passwordHash,
          firstName: "VieScolaire",
          lastName: "Bloc6",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId: otherSchoolId,
          role: "ADMIN",
          adminType: "VIE_SCOLAIRE",
          identifier: "other.viescolaire.bloc6.adm@ultranote.com",
          passwordHash,
          firstName: "OtherVie",
          lastName: "Bloc6",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "TEACHER",
          identifier: "teacher1.bloc6.prof@ultranote.com",
          passwordHash,
          firstName: "Karim",
          lastName: "Mansouri",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "TEACHER",
          identifier: "teacher2.bloc6.prof@ultranote.com",
          passwordHash,
          firstName: "Salima",
          lastName: "Haddad",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId: otherSchoolId,
          role: "TEACHER",
          identifier: "other.teacher.bloc6.prof@ultranote.com",
          passwordHash,
          firstName: "Other",
          lastName: "Teacher",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "STUDENT",
          identifier: "student1.bloc6.stu@ultranote.com",
          passwordHash,
          firstName: "Amine",
          lastName: "Benali",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "STUDENT",
          identifier: "student2.bloc6.stu@ultranote.com",
          passwordHash,
          firstName: "Yasmine",
          lastName: "Khelifi",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "STUDENT",
          identifier: "student3.bloc6.stu@ultranote.com",
          passwordHash,
          firstName: "Walid",
          lastName: "Bouzid",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "PARENT",
          identifier: "parent1.bloc6.par@ultranote.com",
          passwordHash,
          firstName: "Nadia",
          lastName: "Benali",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "PARENT",
          identifier: "parent2.bloc6.par@ultranote.com",
          passwordHash,
          firstName: "Rachid",
          lastName: "Bouzid",
          mustChangePassword: false,
        },
      }),
    ]);

    directionId = direction.id;
    vieScolaireId = vieScolaire.id;
    otherVieScolaireId = otherVieScolaire.id;
    teacher1Id = teacher1.id;
    teacher2Id = teacher2.id;
    otherTeacherId = otherTeacher.id;
    student1Id = student1.id;
    student2Id = student2.id;
    student3Id = student3.id;
    parent1Id = parent1.id;
    parent2Id = parent2.id;

    // Distinct createdAt timestamps on ParentStudent links
    const nowMs = Date.now();
    await prisma.parentStudent.createMany({
      data: [
        {
          parentId: parent1Id,
          studentId: student1Id,
          createdAt: new Date(nowMs + 1000),
        },
        {
          parentId: parent2Id,
          studentId: student3Id,
          createdAt: new Date(nowMs + 2000),
        },
      ],
    });

    const [classA, classB, mathSubject, physicsSubject] = await Promise.all([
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
          defaultCoefficient: 3,
        },
      }),
    ]);

    classAId = classA.id;
    classBId = classB.id;

    await Promise.all([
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
          coefficient: 3,
        },
      }),
      prisma.studentEnrollment.createMany({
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
          {
            studentId: student3Id,
            classId: classBId,
            academicYear: TEST_ACADEMIC_YEAR,
            isActive: true,
          },
        ],
      }),
    ]);

    [
      directionCookie,
      vieScolaireCookie,
      otherVieScolaireCookie,
      teacher1Cookie,
      teacher2Cookie,
      student1Cookie,
      student2Cookie,
      student3Cookie,
      parent1Cookie,
      parent2Cookie,
    ] = await Promise.all([
      loginAs("direction.bloc6.adm@ultranote.com", TEST_PASS),
      loginAs("viescolaire.bloc6.adm@ultranote.com", TEST_PASS),
      loginAs("other.viescolaire.bloc6.adm@ultranote.com", TEST_PASS),
      loginAs("teacher1.bloc6.prof@ultranote.com", TEST_PASS),
      loginAs("teacher2.bloc6.prof@ultranote.com", TEST_PASS),
      loginAs("student1.bloc6.stu@ultranote.com", TEST_PASS),
      loginAs("student2.bloc6.stu@ultranote.com", TEST_PASS),
      loginAs("student3.bloc6.stu@ultranote.com", TEST_PASS),
      loginAs("parent1.bloc6.par@ultranote.com", TEST_PASS),
      loginAs("parent2.bloc6.par@ultranote.com", TEST_PASS),
    ]);
  });

  afterAll(async () => {
    await cleanupTestData();
  });

  describe("POST /api/v1/messages (policy enforcement & upload rejection)", () => {
    it("returns 401 when unauthenticated", async () => {
      const res = await messagesPost(
        jsonRequest("/api/v1/messages", "POST", {
          recipientId: vieScolaireId,
          subject: "Bonjour",
          body: "Message test",
        })
      );
      expect(res.status).toBe(401);
    });

    it("enforces forbidden targets (403) for STUDENT, PARENT, TEACHER, and cross-school senders", async () => {
      const forbiddenCases: Array<{
        label: string;
        cookie: string;
        payload: { recipientId?: string; classId?: string };
      }> = [
        {
          label: "STUDENT -> STUDENT",
          cookie: student1Cookie,
          payload: { recipientId: student2Id },
        },
        {
          label: "STUDENT -> PARENT",
          cookie: student1Cookie,
          payload: { recipientId: parent1Id },
        },
        {
          label: "STUDENT -> ADMIN (DIRECTION)",
          cookie: student1Cookie,
          payload: { recipientId: directionId },
        },
        {
          label: "STUDENT -> unassigned TEACHER",
          cookie: student1Cookie,
          payload: { recipientId: teacher2Id },
        },
        {
          label: "STUDENT -> CLASS broadcast (own class)",
          cookie: student1Cookie,
          payload: { classId: classAId },
        },
        {
          label: "PARENT -> ADMIN (DIRECTION)",
          cookie: parent1Cookie,
          payload: { recipientId: directionId },
        },
        {
          label: "PARENT -> unassigned TEACHER",
          cookie: parent1Cookie,
          payload: { recipientId: teacher2Id },
        },
        {
          label: "PARENT -> STUDENT",
          cookie: parent1Cookie,
          payload: { recipientId: student1Id },
        },
        {
          label: "PARENT -> CLASS broadcast",
          cookie: parent1Cookie,
          payload: { classId: classAId },
        },
        {
          label: "TEACHER -> other CLASS broadcast",
          cookie: teacher1Cookie,
          payload: { classId: classBId },
        },
        {
          label: "TEACHER -> student in other class",
          cookie: teacher1Cookie,
          payload: { recipientId: student3Id },
        },
        {
          label: "TEACHER -> parent of student in other class",
          cookie: teacher1Cookie,
          payload: { recipientId: parent2Id },
        },
        {
          label: "Cross-school STUDENT -> other school VIE_SCOLAIRE",
          cookie: student1Cookie,
          payload: { recipientId: otherVieScolaireId },
        },
        {
          label: "Cross-school ADMIN -> other school TEACHER",
          cookie: directionCookie,
          payload: { recipientId: otherTeacherId },
        },
      ];

      for (const testCase of forbiddenCases) {
        const res = await messagesPost(
          jsonRequest(
            "/api/v1/messages",
            "POST",
            {
              ...testCase.payload,
              subject: `Forbidden: ${testCase.label}`,
              body: "Should be rejected by messaging policy",
            },
            testCase.cookie
          )
        );
        expect(res.status, testCase.label).toBe(403);
      }
    });

    it("rejects XOR target violations (400) and missing targets (404)", async () => {
      const bothRes = await messagesPost(
        jsonRequest(
          "/api/v1/messages",
          "POST",
          {
            recipientId: vieScolaireId,
            classId: classAId,
            subject: "Both",
            body: "Invalid",
          },
          directionCookie
        )
      );
      expect(bothRes.status).toBe(400);

      const neitherRes = await messagesPost(
        jsonRequest(
          "/api/v1/messages",
          "POST",
          { subject: "Neither", body: "Invalid" },
          directionCookie
        )
      );
      expect(neitherRes.status).toBe(400);

      const missingUserRes = await messagesPost(
        jsonRequest(
          "/api/v1/messages",
          "POST",
          {
            recipientId: "non-existent-user-id",
            subject: "Missing",
            body: "Not found",
          },
          directionCookie
        )
      );
      expect(missingUserRes.status).toBe(404);
    });

    it("allows STUDENT -> own TEACHER / VIE_SCOLAIRE, PARENT -> child TEACHER / VIE_SCOLAIRE, TEACHER -> own CLASS, and ADMIN -> any", async () => {
      const allowedCases = [
        {
          label: "STUDENT -> own TEACHER",
          cookie: student1Cookie,
          payload: { recipientId: teacher1Id },
        },
        {
          label: "STUDENT -> ADMIN (VIE_SCOLAIRE)",
          cookie: student1Cookie,
          payload: { recipientId: vieScolaireId },
        },
        {
          label: "PARENT -> child's TEACHER",
          cookie: parent1Cookie,
          payload: { recipientId: teacher1Id },
        },
        {
          label: "PARENT -> ADMIN (VIE_SCOLAIRE)",
          cookie: parent1Cookie,
          payload: { recipientId: vieScolaireId },
        },
        {
          label: "TEACHER -> own CLASS broadcast",
          cookie: teacher1Cookie,
          payload: { classId: classAId },
        },
        {
          label: "ADMIN (DIRECTION) -> any CLASS",
          cookie: directionCookie,
          payload: { classId: classBId },
        },
      ];

      for (const testCase of allowedCases) {
        const res = await messagesPost(
          jsonRequest(
            "/api/v1/messages",
            "POST",
            {
              ...testCase.payload,
              subject: `Allowed: ${testCase.label}`,
              body: "Texte uniquement conforme V1",
            },
            testCase.cookie
          )
        );
        expect(res.status, testCase.label).toBe(201);
        const data = (await res.json()) as { message: InboxMessageItem };
        expect(data.message.id).toBeTruthy();
        expect(data.message.isRead).toBe(false);
      }
    });

    it("rejects multipart/form-data (415), application/octet-stream (415), and JSON attachment/files/document payloads (400 UPLOADS_DISABLED_V1)", async () => {
      const multipartRes = await messagesPost(
        binaryRequest(
          "/api/v1/messages",
          "POST",
          "multipart/form-data; boundary=----ultranoteTest",
          teacher1Cookie
        )
      );
      expect(multipartRes.status).toBe(415);
      const multipartJson = (await multipartRes.json()) as {
        error: { code: string };
      };
      expect(multipartJson.error.code).toBe("UPLOADS_DISABLED_V1");

      const octetRes = await messagesPost(
        binaryRequest(
          "/api/v1/messages",
          "POST",
          "application/octet-stream",
          teacher1Cookie
        )
      );
      expect(octetRes.status).toBe(415);

      const uploadPayloads: Array<Record<string, unknown>> = [
        {
          recipientId: vieScolaireId,
          subject: "Upload test",
          body: "Body",
          attachment: { name: "bulletin.pdf" },
        },
        {
          recipientId: vieScolaireId,
          subject: "Upload test",
          body: "Body",
          files: ["a.png"],
        },
        {
          recipientId: vieScolaireId,
          subject: "Upload test",
          body: "Body",
          document: "certificat.pdf",
        },
        {
          recipientId: vieScolaireId,
          subject: "Upload test",
          body: "Body",
          meta: { attachments: [{ url: "https://example.com/a.pdf" }] },
        },
      ];

      for (const payload of uploadPayloads) {
        const res = await messagesPost(
          jsonRequest("/api/v1/messages", "POST", payload, student1Cookie)
        );
        expect(res.status).toBe(400);
        const body = (await res.json()) as { error: { code: string } };
        expect(body.error.code).toBe("UPLOADS_DISABLED_V1");
      }
    });
  });

  describe("GET /api/v1/messages & PATCH /api/v1/messages/[id]/read (per-user MessageRead isolation)", () => {
    let broadcastId = "";
    let directToTeacherId = "";

    beforeAll(async () => {
      // Clear prior messages in this test school so unread counts are exact
      await prisma.messageRead.deleteMany({
        where: { message: { schoolId } },
      });
      await prisma.message.deleteMany({
        where: { schoolId },
      });

      const broadcastRes = await messagesPost(
        jsonRequest(
          "/api/v1/messages",
          "POST",
          {
            classId: classAId,
            subject: "Devoir surveillé Dimanche",
            body: "Réviser les chapitres 1 et 2 pour dimanche matin.",
          },
          teacher1Cookie
        )
      );
      expect(broadcastRes.status).toBe(201);
      broadcastId = ((await broadcastRes.json()) as { message: { id: string } })
        .message.id;

      const directRes = await messagesPost(
        jsonRequest(
          "/api/v1/messages",
          "POST",
          {
            recipientId: teacher1Id,
            subject: "Question exercice 3",
            body: "Bonjour professeur, puis-je avoir une précision sur l'exercice 3 ?",
          },
          student1Cookie
        )
      );
      expect(directRes.status).toBe(201);
      directToTeacherId = (
        (await directRes.json()) as { message: { id: string } }
      ).message.id;
    });

    it("returns 401 on GET /api/v1/messages when unauthenticated", async () => {
      const res = await messagesGet(jsonRequest("/api/v1/messages", "GET"));
      expect(res.status).toBe(401);
    });

    it("shows classId broadcast as unread in student1, student2, and parent1 inboxes while isolating classB users and allowedRecipients", async () => {
      const [s1Res, s2Res, p1Res, s3Res, t1Res] = await Promise.all([
        messagesGet(jsonRequest("/api/v1/messages", "GET", undefined, student1Cookie)),
        messagesGet(jsonRequest("/api/v1/messages", "GET", undefined, student2Cookie)),
        messagesGet(jsonRequest("/api/v1/messages", "GET", undefined, parent1Cookie)),
        messagesGet(jsonRequest("/api/v1/messages", "GET", undefined, student3Cookie)),
        messagesGet(jsonRequest("/api/v1/messages", "GET", undefined, teacher1Cookie)),
      ]);

      expect(s1Res.status).toBe(200);
      expect(s2Res.status).toBe(200);
      expect(p1Res.status).toBe(200);
      expect(s3Res.status).toBe(200);
      expect(t1Res.status).toBe(200);

      const s1Body = (await s1Res.json()) as MessagesResponseBody;
      const s2Body = (await s2Res.json()) as MessagesResponseBody;
      const p1Body = (await p1Res.json()) as MessagesResponseBody;
      const s3Body = (await s3Res.json()) as MessagesResponseBody;
      const t1Body = (await t1Res.json()) as MessagesResponseBody;

      // student1, student2, and parent1 all see the unread classA broadcast
      for (const body of [s1Body, s2Body, p1Body]) {
        expect(body.unreadCount).toBe(1);
        const msg = body.inbox.find((m) => m.id === broadcastId);
        expect(msg).toBeDefined();
        expect(msg?.isRead).toBe(false);
        expect(msg?.readAt).toBeNull();
      }

      // allowedRecipients for student1: own teacher + VIE_SCOLAIRE only (no DIRECTION, no student2, no classes)
      const s1AllowedIds = s1Body.allowedRecipients.users.map((u) => u.id);
      expect(s1AllowedIds).toContain(teacher1Id);
      expect(s1AllowedIds).toContain(vieScolaireId);
      expect(s1AllowedIds).not.toContain(directionId);
      expect(s1AllowedIds).not.toContain(student2Id);
      expect(s1AllowedIds).not.toContain(teacher2Id);
      expect(s1Body.allowedRecipients.classes).toEqual([]);

      // allowedRecipients for parent1: child's teacher + VIE_SCOLAIRE only
      const p1AllowedIds = p1Body.allowedRecipients.users.map((u) => u.id);
      expect(p1AllowedIds).toContain(teacher1Id);
      expect(p1AllowedIds).toContain(vieScolaireId);
      expect(p1AllowedIds).not.toContain(directionId);
      expect(p1AllowedIds).not.toContain(teacher2Id);
      expect(p1Body.allowedRecipients.classes).toEqual([]);

      // student3 in classB does NOT see classA broadcast
      expect(s3Body.inbox.some((m) => m.id === broadcastId)).toBe(false);
      expect(s3Body.unreadCount).toBe(0);

      // teacher1 sees their sent broadcast in `sent` (not `inbox`) and direct message from student1 in `inbox`
      expect(t1Body.sent.some((m) => m.id === broadcastId)).toBe(true);
      expect(t1Body.inbox.some((m) => m.id === broadcastId)).toBe(false);
      expect(t1Body.inbox.some((m) => m.id === directToTeacherId)).toBe(true);
      expect(t1Body.unreadCount).toBe(1);
    });

    it("isolates MessageRead per user when student1 and parent1 mark the classA broadcast as read", async () => {
      // 1. student1 marks broadcast as read
      const s1ReadRes = await messageReadPatch(
        jsonRequest(
          `/api/v1/messages/${broadcastId}/read`,
          "PATCH",
          undefined,
          student1Cookie
        ),
        { params: Promise.resolve({ id: broadcastId }) }
      );
      expect(s1ReadRes.status).toBe(200);
      const s1ReadJson = (await s1ReadRes.json()) as {
        messageId: string;
        isRead: boolean;
        readAt: string;
      };
      expect(s1ReadJson.messageId).toBe(broadcastId);
      expect(s1ReadJson.isRead).toBe(true);
      expect(s1ReadJson.readAt).toBeTruthy();

      // student1 unreadCount drops to 0, while student2 & parent1 remain unread (unreadCount = 1)
      const [s1After, s2After, p1After] = await Promise.all([
        messagesGet(jsonRequest("/api/v1/messages", "GET", undefined, student1Cookie)),
        messagesGet(jsonRequest("/api/v1/messages", "GET", undefined, student2Cookie)),
        messagesGet(jsonRequest("/api/v1/messages", "GET", undefined, parent1Cookie)),
      ]);

      const s1Body = (await s1After.json()) as MessagesResponseBody;
      const s2Body = (await s2After.json()) as MessagesResponseBody;
      const p1Body = (await p1After.json()) as MessagesResponseBody;

      expect(s1Body.unreadCount).toBe(0);
      expect(s1Body.inbox.find((m) => m.id === broadcastId)?.isRead).toBe(true);

      expect(s2Body.unreadCount).toBe(1);
      expect(s2Body.inbox.find((m) => m.id === broadcastId)?.isRead).toBe(false);

      expect(p1Body.unreadCount).toBe(1);
      expect(p1Body.inbox.find((m) => m.id === broadcastId)?.isRead).toBe(false);

      // 2. parent1 (parent of actively enrolled student1 in classA) marks broadcast as read -> 200
      const p1ReadRes = await messageReadPatch(
        jsonRequest(
          `/api/v1/messages/${broadcastId}/read`,
          "PATCH",
          undefined,
          parent1Cookie
        ),
        { params: Promise.resolve({ id: broadcastId }) }
      );
      expect(p1ReadRes.status).toBe(200);

      // parent1 unreadCount drops to 0, while student2 STILL sees it unread!
      const [p1Final, s2Final] = await Promise.all([
        messagesGet(jsonRequest("/api/v1/messages", "GET", undefined, parent1Cookie)),
        messagesGet(jsonRequest("/api/v1/messages", "GET", undefined, student2Cookie)),
      ]);
      const p1FinalBody = (await p1Final.json()) as MessagesResponseBody;
      const s2FinalBody = (await s2Final.json()) as MessagesResponseBody;

      expect(p1FinalBody.unreadCount).toBe(0);
      expect(p1FinalBody.inbox.find((m) => m.id === broadcastId)?.isRead).toBe(true);
      expect(s2FinalBody.unreadCount).toBe(1);
      expect(s2FinalBody.inbox.find((m) => m.id === broadcastId)?.isRead).toBe(false);
    });

    it("returns 403 when unrelated student, parent, unassigned teacher, or other-school user tries to mark classA broadcast or direct message read", async () => {
      const unauthorizedCookies = [
        student3Cookie,
        parent2Cookie,
        teacher2Cookie,
        otherVieScolaireCookie,
      ];

      for (const cookie of unauthorizedCookies) {
        const res = await messageReadPatch(
          jsonRequest(
            `/api/v1/messages/${broadcastId}/read`,
            "PATCH",
            undefined,
            cookie
          ),
          { params: Promise.resolve({ id: broadcastId }) }
        );
        expect(res.status).toBe(403);
      }

      // Unrelated user cannot mark direct message addressed to teacher1 as read
      const directForbidden = await messageReadPatch(
        jsonRequest(
          `/api/v1/messages/${directToTeacherId}/read`,
          "PATCH",
          undefined,
          student2Cookie
        ),
        { params: Promise.resolve({ id: directToTeacherId }) }
      );
      expect(directForbidden.status).toBe(403);

      // teacher1 CAN mark their direct message as read -> 200 & unreadCount drops to 0
      const directOk = await messageReadPatch(
        jsonRequest(
          `/api/v1/messages/${directToTeacherId}/read`,
          "PATCH",
          undefined,
          teacher1Cookie
        ),
        { params: Promise.resolve({ id: directToTeacherId }) }
      );
      expect(directOk.status).toBe(200);

      const t1After = await messagesGet(
        jsonRequest("/api/v1/messages", "GET", undefined, teacher1Cookie)
      );
      expect(((await t1After.json()) as MessagesResponseBody).unreadCount).toBe(0);

      // Multipart upload attempt on read endpoint rejected with 415
      const multipartReadRes = await messageReadPatch(
        binaryRequest(
          `/api/v1/messages/${broadcastId}/read`,
          "PATCH",
          "multipart/form-data; boundary=----ultranoteTest",
          student2Cookie
        ),
        { params: Promise.resolve({ id: broadcastId }) }
      );
      expect(multipartReadRes.status).toBe(415);
    });
  });

  describe("GET /api/v1/notifications & PATCH /api/v1/notifications (per-user isolation)", () => {
    let student1Notif1Id = "";
    let student1Notif2Id = "";
    let parent1NotifId = "";

    beforeAll(async () => {
      await prisma.notification.deleteMany({
        where: { schoolId: { in: [schoolId, otherSchoolId] } },
      });

      const [n1, n2, np, nOther] = await Promise.all([
        prisma.notification.create({
          data: {
            schoolId,
            targetUserId: student1Id,
            eventType: "TERM_CLOSED",
            titleKey: "notifications.termClosed",
            payload: { term: "T1", academicYear: TEST_ACADEMIC_YEAR },
          },
        }),
        prisma.notification.create({
          data: {
            schoolId,
            targetUserId: student1Id,
            eventType: "RESULTS_PUBLISHED",
            titleKey: "notifications.resultsPublished",
            payload: { term: "T1", academicYear: TEST_ACADEMIC_YEAR },
          },
        }),
        prisma.notification.create({
          data: {
            schoolId,
            targetUserId: parent1Id,
            eventType: "ABSENCE_JUSTIFIED",
            titleKey: "notifications.absenceJustified",
            payload: { studentId: student1Id },
          },
        }),
        prisma.notification.create({
          data: {
            schoolId: otherSchoolId,
            targetUserId: otherVieScolaireId,
            eventType: "TERM_OPENED",
            titleKey: "notifications.termOpened",
            payload: { term: "T1" },
          },
        }),
      ]);

      student1Notif1Id = n1.id;
      student1Notif2Id = n2.id;
      parent1NotifId = np.id;
      void nOther;
    });

    it("returns 401 when unauthenticated", async () => {
      const getRes = await notificationsGet(
        jsonRequest("/api/v1/notifications", "GET")
      );
      expect(getRes.status).toBe(401);

      const patchRes = await notificationsPatch(
        jsonRequest("/api/v1/notifications", "PATCH", { markAll: true })
      );
      expect(patchRes.status).toBe(401);
    });

    it("isolates notifications per targetUserId and forbids marking another user's notification read", async () => {
      const s1GetRes = await notificationsGet(
        jsonRequest("/api/v1/notifications", "GET", undefined, student1Cookie)
      );
      expect(s1GetRes.status).toBe(200);
      const s1GetBody = (await s1GetRes.json()) as {
        notifications: Array<{ id: string; readAt: string | null }>;
        unreadCount: number;
      };
      expect(s1GetBody.unreadCount).toBe(2);
      expect(s1GetBody.notifications.map((n) => n.id).sort()).toEqual(
        [student1Notif1Id, student1Notif2Id].sort()
      );
      expect(s1GetBody.notifications.some((n) => n.id === parent1NotifId)).toBe(
        false
      );

      // student1 trying to mark parent1's notification read -> 404 (not owned by student1)
      const crossUserPatch = await notificationsPatch(
        jsonRequest(
          "/api/v1/notifications",
          "PATCH",
          { id: parent1NotifId },
          student1Cookie
        )
      );
      expect(crossUserPatch.status).toBe(404);

      // parent1's notification remains unread
      const p1GetRes = await notificationsGet(
        jsonRequest("/api/v1/notifications", "GET", undefined, parent1Cookie)
      );
      expect(p1GetRes.status).toBe(200);
      const p1GetBody = (await p1GetRes.json()) as {
        notifications: Array<{ id: string; readAt: string | null }>;
        unreadCount: number;
      };
      expect(p1GetBody.unreadCount).toBe(1);
      expect(p1GetBody.notifications[0]?.id).toBe(parent1NotifId);
      expect(p1GetBody.notifications[0]?.readAt).toBeNull();
    });

    it("marks single notification and markAll read for session user without affecting other users", async () => {
      // Single mark read
      const singleRes = await notificationsPatch(
        jsonRequest(
          "/api/v1/notifications",
          "PATCH",
          { id: student1Notif1Id },
          student1Cookie
        )
      );
      expect(singleRes.status).toBe(200);
      const singleBody = (await singleRes.json()) as {
        updatedCount: number;
        unreadCount: number;
      };
      expect(singleBody.updatedCount).toBe(1);
      expect(singleBody.unreadCount).toBe(1);

      // Mark all remaining for student1
      const allRes = await notificationsPatch(
        jsonRequest(
          "/api/v1/notifications",
          "PATCH",
          { markAll: true },
          student1Cookie
        )
      );
      expect(allRes.status).toBe(200);
      const allBody = (await allRes.json()) as {
        updatedCount: number;
        unreadCount: number;
      };
      expect(allBody.updatedCount).toBe(1);
      expect(allBody.unreadCount).toBe(0);

      // parent1's unread notification is untouched
      const p1GetRes = await notificationsGet(
        jsonRequest("/api/v1/notifications", "GET", undefined, parent1Cookie)
      );
      const p1Body = (await p1GetRes.json()) as { unreadCount: number };
      expect(p1Body.unreadCount).toBe(1);

      // Upload rejection on notifications PATCH
      const uploadRes = await notificationsPatch(
        jsonRequest(
          "/api/v1/notifications",
          "PATCH",
          { markAll: true, attachment: "bad.pdf" },
          student1Cookie
        )
      );
      expect(uploadRes.status).toBe(400);
    });
  });
});
