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
import { GET as meGet } from "@/app/api/v1/auth/me/route";
import { POST as changePasswordPost } from "@/app/api/v1/auth/change-password/route";
import {
  GET as adminUsersGet,
  PATCH as adminUsersPatch,
  POST as adminUsersPost,
} from "@/app/api/v1/admin/users/route";
import { POST as adminUsersImportPost } from "@/app/api/v1/admin/users/import/route";
import {
  GET as adminClassesGet,
  POST as adminClassesPost,
} from "@/app/api/v1/admin/classes/route";
import {
  GET as adminSubjectsGet,
  POST as adminSubjectsPost,
} from "@/app/api/v1/admin/subjects/route";

const TEST_SCHOOL_NAME = "__test_bloc2_admin_users_school__";
const TEST_ACADEMIC_YEAR = "2026-2027";
const TEST_ADMIN_PASS = "AdminPass123!";

const RESERVED_IDENTIFIERS = [
  "admin.bloc2.adm@ultranote.com",
  "mohamed.benali.stu@ultranote.com",
  "mohamed.benali.a.stu@ultranote.com",
  "karim.mansouri.prof@ultranote.com",
  "amina.khelifi.par@ultranote.com",
  "yasmine.zerrouki.stu@ultranote.com",
  "rayan.kaci.stu@ultranote.com",
  "lina.mansour.stu@ultranote.com",
  "amir.taleb.stu@ultranote.com",
  "sara.hadj.stu@ultranote.com",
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

async function loginAs(identifier: string, password: string) {
  const res = await loginPost(
    jsonRequest("/api/v1/auth/login", "POST", { identifier, password })
  );
  const body = await res.json();
  return {
    res,
    body,
    cookie: res.status === 200 ? extractSessionCookie(res) : "",
  };
}

async function cleanupTestData() {
  const schools = await prisma.school.findMany({
    where: { name: TEST_SCHOOL_NAME },
    select: { id: true },
  });
  const schoolIds = schools.map((s) => s.id);

  if (schoolIds.length > 0) {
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

describe("Bloc 2 integration: local auth, RBAC, accounts, CSV import, classes & subjects", () => {
  let schoolId = "";
  let adminCookie = "";
  let adminIdentifier = "admin.bloc2.adm@ultranote.com";

  let student1Id = "";
  let student1Identifier = "";
  let student1TempPass = "";
  let student1Cookie = "";

  let student2Id = "";
  let teacherId = "";
  let teacherCookie = "";
  let parentId = "";
  let parentCookie = "";

  let classId = "";
  let subjectId = "";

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

    const adminHash = await hashPassword(TEST_ADMIN_PASS);
    await prisma.user.create({
      data: {
        schoolId,
        role: "ADMIN",
        adminType: "DIRECTION",
        identifier: adminIdentifier,
        passwordHash: adminHash,
        firstName: "Admin",
        lastName: "Bloc2",
        locale: "fr",
        mustChangePassword: false,
        isActive: true,
      },
    });

    const adminLogin = await loginAs(adminIdentifier, TEST_ADMIN_PASS);
    expect(adminLogin.res.status).toBe(200);
    adminCookie = adminLogin.cookie;
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  it("sets ultranote_session on login, allows /auth/me when mustChangePassword=true, and updates password via /auth/change-password", async () => {
    // Unauthenticated /auth/me -> 401
    const unauthMe = await meGet(jsonRequest("/api/v1/auth/me", "GET"));
    expect(unauthMe.status).toBe(401);

    // Invalid login -> 401
    const badLogin = await loginAs(adminIdentifier, "WrongPassword!");
    expect(badLogin.res.status).toBe(401);

    // Create a student account (mustChangePassword: true by default)
    const createRes = await adminUsersPost(
      jsonRequest(
        "/api/v1/admin/users",
        "POST",
        {
          firstName: "Sara",
          lastName: "Hadj",
          role: "STUDENT",
        },
        adminCookie
      )
    );
    expect(createRes.status).toBe(201);
    const createdBody = await createRes.json();
    expect(createdBody.user.identifier).toBe("sara.hadj.stu@ultranote.com");
    expect(createdBody.user.mustChangePassword).toBe(true);
    expect(typeof createdBody.temporaryPassword).toBe("string");
    expect(createdBody.temporaryPassword.length).toBeGreaterThanOrEqual(10);

    const saraIdentifier: string = createdBody.user.identifier;
    const saraTempPass: string = createdBody.temporaryPassword;

    // Login sets ultranote_session cookie
    const saraLogin = await loginAs(saraIdentifier, saraTempPass);
    expect(saraLogin.res.status).toBe(200);
    expect(saraLogin.res.headers.get("set-cookie")).toContain(
      `${SESSION_COOKIE_NAME}=`
    );
    let saraCookie = saraLogin.cookie;

    // GET /api/v1/auth/me works even when mustChangePassword === true
    const meBefore = await meGet(
      jsonRequest("/api/v1/auth/me", "GET", undefined, saraCookie)
    );
    expect(meBefore.status).toBe(200);
    const meBeforeBody = await meBefore.json();
    expect(meBeforeBody.user.identifier).toBe(saraIdentifier);
    expect(meBeforeBody.user.mustChangePassword).toBe(true);

    // Change password clears mustChangePassword and updates passwordHash
    const newPass = "SaraNewPass123!";
    const changeRes = await changePasswordPost(
      jsonRequest(
        "/api/v1/auth/change-password",
        "POST",
        { currentPassword: saraTempPass, newPassword: newPass },
        saraCookie
      )
    );
    expect(changeRes.status).toBe(200);
    if (changeRes.headers.get("set-cookie")?.includes(`${SESSION_COOKIE_NAME}=`)) {
      saraCookie = extractSessionCookie(changeRes);
    }

    const meAfter = await meGet(
      jsonRequest("/api/v1/auth/me", "GET", undefined, saraCookie)
    );
    expect(meAfter.status).toBe(200);
    const meAfterBody = await meAfter.json();
    expect(meAfterBody.user.mustChangePassword).toBe(false);

    const oldPassRetry = await loginAs(saraIdentifier, saraTempPass);
    expect(oldPassRetry.res.status).toBe(401);

    const newPassLogin = await loginAs(saraIdentifier, newPass);
    expect(newPassLogin.res.status).toBe(200);

    // Logout clears cookie
    const logoutRes = await logoutPost(
      jsonRequest("/api/v1/auth/logout", "POST", undefined, newPassLogin.cookie)
    );
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get("set-cookie")).toContain(`${SESSION_COOKIE_NAME}=`);
  });

  it("rejects duplicate normalized student with 409 DUPLICATE_IDENTIFIER (no numeric suffix) and allows manual customIdentifier", async () => {
    const firstRes = await adminUsersPost(
      jsonRequest(
        "/api/v1/admin/users",
        "POST",
        {
          firstName: "Mohamed",
          lastName: "Ben Ali",
          role: "STUDENT",
        },
        adminCookie
      )
    );
    expect(firstRes.status).toBe(201);
    const firstBody = await firstRes.json();
    expect(firstBody.user.identifier).toBe("mohamed.benali.stu@ultranote.com");
    student1Id = firstBody.user.id;
    student1Identifier = firstBody.user.identifier;
    student1TempPass = firstBody.temporaryPassword;

    // Duplicate after accent & whitespace normalization
    const dupRes = await adminUsersPost(
      jsonRequest(
        "/api/v1/admin/users",
        "POST",
        {
          firstName: "Mohaméd",
          lastName: "Bèn   Ali",
          role: "STUDENT",
        },
        adminCookie
      )
    );
    expect(dupRes.status).toBe(409);
    const dupBody = await dupRes.json();
    expect(dupBody.error.code).toBe("DUPLICATE_IDENTIFIER");
    expect(dupBody.error.details?.identifier).toBe(
      "mohamed.benali.stu@ultranote.com"
    );

    // Verify NO auto-suffixed account (e.g. mohamed.benali2...) was created
    const benaliUsers = await prisma.user.findMany({
      where: {
        schoolId,
        identifier: { startsWith: "mohamed.benali" },
      },
    });
    expect(benaliUsers).toHaveLength(1);

    // Invalid customIdentifier (wrong role suffix) -> 400
    const badCustomRes = await adminUsersPost(
      jsonRequest(
        "/api/v1/admin/users",
        "POST",
        {
          firstName: "Mohaméd",
          lastName: "Bèn Ali",
          role: "STUDENT",
          customIdentifier: "mohamed.benali.a.prof@ultranote.com",
        },
        adminCookie
      )
    );
    expect(badCustomRes.status).toBe(400);

    // Manual resolution via customIdentifier -> 201
    const customRes = await adminUsersPost(
      jsonRequest(
        "/api/v1/admin/users",
        "POST",
        {
          firstName: "Mohaméd",
          lastName: "Bèn Ali",
          role: "STUDENT",
          customIdentifier: "mohamed.benali.a.stu@ultranote.com",
        },
        adminCookie
      )
    );
    expect(customRes.status).toBe(201);
    const customBody = await customRes.json();
    expect(customBody.user.identifier).toBe("mohamed.benali.a.stu@ultranote.com");
    student2Id = customBody.user.id;
  });

  it("enforces RBAC: 401 unauthenticated and 403 for STUDENT, TEACHER, and PARENT on /api/v1/admin/users", async () => {
    // Create teacher & parent accounts
    const teacherRes = await adminUsersPost(
      jsonRequest(
        "/api/v1/admin/users",
        "POST",
        {
          firstName: "Karim",
          lastName: "Mansouri",
          role: "TEACHER",
        },
        adminCookie
      )
    );
    expect(teacherRes.status).toBe(201);
    const teacherBody = await teacherRes.json();
    teacherId = teacherBody.user.id;

    const parentRes = await adminUsersPost(
      jsonRequest(
        "/api/v1/admin/users",
        "POST",
        {
          firstName: "Amina",
          lastName: "Khelifi",
          role: "PARENT",
        },
        adminCookie
      )
    );
    expect(parentRes.status).toBe(201);
    const parentBody = await parentRes.json();
    parentId = parentBody.user.id;

    student1Cookie = (await loginAs(student1Identifier, student1TempPass)).cookie;
    teacherCookie = (
      await loginAs(teacherBody.user.identifier, teacherBody.temporaryPassword)
    ).cookie;
    parentCookie = (
      await loginAs(parentBody.user.identifier, parentBody.temporaryPassword)
    ).cookie;

    // Unauthenticated -> 401
    expect((await adminUsersGet(jsonRequest("/api/v1/admin/users", "GET"))).status).toBe(401);
    expect(
      (
        await adminUsersPost(
          jsonRequest("/api/v1/admin/users", "POST", {
            firstName: "X",
            lastName: "Y",
            role: "STUDENT",
          })
        )
      ).status
    ).toBe(401);

    // Non-admin roles -> 403
    for (const cookie of [student1Cookie, teacherCookie, parentCookie]) {
      const getRes = await adminUsersGet(
        jsonRequest("/api/v1/admin/users", "GET", undefined, cookie)
      );
      expect(getRes.status).toBe(403);

      const postRes = await adminUsersPost(
        jsonRequest(
          "/api/v1/admin/users",
          "POST",
          { firstName: "X", lastName: "Y", role: "STUDENT" },
          cookie
        )
      );
      expect(postRes.status).toBe(403);
    }

    // Admin GET returns users without passwordHash
    const listRes = await adminUsersGet(
      jsonRequest("/api/v1/admin/users", "GET", undefined, adminCookie)
    );
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    const users = Array.isArray(listBody) ? listBody : listBody.users;
    expect(Array.isArray(users)).toBe(true);
    expect(users.length).toBeGreaterThanOrEqual(4);
    for (const u of users) {
      expect(u.passwordHash).toBeUndefined();
    }
  });

  it("creates classes, subjects, and ClassSubject with per-class coefficient", async () => {
    const classRes = await adminClassesPost(
      jsonRequest(
        "/api/v1/admin/classes",
        "POST",
        {
          name: "3AM1",
          level: "3AM",
          academicYear: TEST_ACADEMIC_YEAR,
        },
        adminCookie
      )
    );
    expect(classRes.status).toBe(201);
    const classBody = await classRes.json();
    const createdClass = classBody.class ?? classBody;
    expect(createdClass.name).toBe("3AM1");
    classId = createdClass.id;

    // Duplicate class in same school + academicYear -> 409
    const dupClassRes = await adminClassesPost(
      jsonRequest(
        "/api/v1/admin/classes",
        "POST",
        {
          name: "3AM1",
          level: "3AM",
          academicYear: TEST_ACADEMIC_YEAR,
        },
        adminCookie
      )
    );
    expect(dupClassRes.status).toBe(409);

    // Create Subject
    const subjectRes = await adminSubjectsPost(
      jsonRequest(
        "/api/v1/admin/subjects",
        "POST",
        {
          nameFr: "Mathématiques",
          nameAr: "الرياضيات",
          nameEn: "Mathematics",
          defaultCoefficient: 4,
        },
        adminCookie
      )
    );
    expect(subjectRes.status).toBe(201);
    const subjectBody = await subjectRes.json();
    const createdSubject = subjectBody.subject ?? subjectBody;
    expect(createdSubject.nameFr).toBe("Mathématiques");
    subjectId = createdSubject.id;

    // Create ClassSubject with per-class coefficient = 5
    const csRes = await adminSubjectsPost(
      jsonRequest(
        "/api/v1/admin/subjects",
        "POST",
        {
          classId,
          subjectId,
          teacherId,
          coefficient: 5,
        },
        adminCookie
      )
    );
    expect(csRes.status).toBe(201);

    const dbClassSubject = await prisma.classSubject.findUnique({
      where: { classId_subjectId: { classId, subjectId } },
    });
    expect(dbClassSubject).not.toBeNull();
    expect(dbClassSubject?.coefficient).toBe(5);
    expect(dbClassSubject?.teacherId).toBe(teacherId);

    const getClassesRes = await adminClassesGet(
      jsonRequest("/api/v1/admin/classes", "GET", undefined, adminCookie)
    );
    expect(getClassesRes.status).toBe(200);

    const getSubjectsRes = await adminSubjectsGet(
      jsonRequest("/api/v1/admin/subjects", "GET", undefined, adminCookie)
    );
    expect(getSubjectsRes.status).toBe(200);
  });

  it("imports students + enrollments atomically from CSV (201) and rejects intra-CSV or existing-DB duplicates atomically (409)", async () => {
    // 1. Valid CSV import
    const validCsv = [
      "firstName,lastName,className",
      "Yasmine,Zerrouki,3AM1",
      "Rayan,Kaci,3AM1",
    ].join("\n");

    const importOk = await adminUsersImportPost(
      jsonRequest(
        "/api/v1/admin/users/import",
        "POST",
        { csv: validCsv },
        adminCookie
      )
    );
    expect(importOk.status).toBe(201);
    const importOkBody = await importOk.json();
    expect(importOkBody.created).toHaveLength(2);
    expect(
      importOkBody.created.map((c: { user: { identifier: string } }) => c.user.identifier).sort()
    ).toEqual([
      "rayan.kaci.stu@ultranote.com",
      "yasmine.zerrouki.stu@ultranote.com",
    ]);

    const enrollments = await prisma.studentEnrollment.findMany({
      where: {
        classId,
        isActive: true,
        student: {
          identifier: {
            in: [
              "yasmine.zerrouki.stu@ultranote.com",
              "rayan.kaci.stu@ultranote.com",
            ],
          },
        },
      },
    });
    expect(enrollments).toHaveLength(2);

    // 2. Intra-CSV duplicate -> 409 atomic rejection
    const intraDupCsv = [
      "firstName,lastName,className",
      "Lina,Mansour,3AM1",
      "Lîna,Mansour,3AM1",
    ].join("\n");

    const intraDupRes = await adminUsersImportPost(
      jsonRequest(
        "/api/v1/admin/users/import",
        "POST",
        { csv: intraDupCsv },
        adminCookie
      )
    );
    expect(intraDupRes.status).toBe(409);

    const linaCount = await prisma.user.count({
      where: { identifier: "lina.mansour.stu@ultranote.com" },
    });
    expect(linaCount).toBe(0);

    // 3. Existing-DB duplicate paired with a new row -> 409 atomic rejection (new row must NOT be inserted)
    const dbDupCsv = [
      "firstName,lastName,className",
      "Amir,Taleb,3AM1",
      "Mohamed,Ben Ali,3AM1",
    ].join("\n");

    const dbDupRes = await adminUsersImportPost(
      jsonRequest(
        "/api/v1/admin/users/import",
        "POST",
        { csv: dbDupCsv },
        adminCookie
      )
    );
    expect(dbDupRes.status).toBe(409);

    const amirCount = await prisma.user.count({
      where: { identifier: "amir.taleb.stu@ultranote.com" },
    });
    expect(amirCount).toBe(0);
  });

  it("links a PARENT to multiple STUDENTs and resets password with mustChangePassword=true via PATCH /api/v1/admin/users", async () => {
    const link1Res = await adminUsersPatch(
      jsonRequest(
        "/api/v1/admin/users",
        "PATCH",
        { action: "LINK_PARENT", parentId, studentId: student1Id },
        adminCookie
      )
    );
    expect(link1Res.status).toBe(200);

    const link2Res = await adminUsersPatch(
      jsonRequest(
        "/api/v1/admin/users",
        "PATCH",
        { action: "LINK_PARENT", parentId, studentId: student2Id },
        adminCookie
      )
    );
    expect(link2Res.status).toBe(200);

    const links = await prisma.parentStudent.findMany({
      where: { parentId },
    });
    expect(links.map((l) => l.studentId).sort()).toEqual(
      [student1Id, student2Id].sort()
    );

    // Simulate student1 having already changed password, then admin resets it
    await prisma.user.update({
      where: { id: student1Id },
      data: { mustChangePassword: false },
    });

    const resetRes = await adminUsersPatch(
      jsonRequest(
        "/api/v1/admin/users",
        "PATCH",
        { action: "RESET_PASSWORD", userId: student1Id },
        adminCookie
      )
    );
    expect(resetRes.status).toBe(200);
    const resetBody = await resetRes.json();
    expect(typeof resetBody.temporaryPassword).toBe("string");
    expect(resetBody.temporaryPassword.length).toBeGreaterThanOrEqual(10);
    expect(resetBody.user.mustChangePassword).toBe(true);

    const updatedStudent = await prisma.user.findUnique({
      where: { id: student1Id },
    });
    expect(updatedStudent?.mustChangePassword).toBe(true);

    const relogin = await loginAs(
      student1Identifier,
      resetBody.temporaryPassword
    );
    expect(relogin.res.status).toBe(200);
  });

  it("rejects multipart/form-data (415) and JSON payloads containing attachment/file keys (400)", async () => {
    const multipartReq = new NextRequest(
      "http://localhost:3000/api/v1/admin/users/import",
      {
        method: "POST",
        headers: {
          "content-type": "multipart/form-data; boundary=----ultranote",
          cookie: adminCookie,
        },
        body: "------ultranote--",
      }
    );
    const multipartRes = await adminUsersImportPost(multipartReq);
    expect(multipartRes.status).toBe(415);
    const multipartBody = await multipartRes.json();
    expect(multipartBody.error.code).toBe("UPLOADS_DISABLED_V1");

    const attachmentJsonRes = await adminUsersImportPost(
      jsonRequest(
        "/api/v1/admin/users/import",
        "POST",
        {
          csv: "firstName,lastName,className\nTest,User,3AM1",
          attachment: "data:text/csv;base64,YQ==",
        },
        adminCookie
      )
    );
    expect(attachmentJsonRes.status).toBe(400);
    const attachmentBody = await attachmentJsonRes.json();
    expect(attachmentBody.error.code).toBe("UPLOADS_DISABLED_V1");

    const fileJsonRes = await adminUsersPost(
      jsonRequest(
        "/api/v1/admin/users",
        "POST",
        {
          firstName: "Test",
          lastName: "Upload",
          role: "STUDENT",
          file: { name: "avatar.png" },
        },
        adminCookie
      )
    );
    expect(fileJsonRes.status).toBe(400);
    const fileBody = await fileJsonRes.json();
    expect(fileBody.error.code).toBe("UPLOADS_DISABLED_V1");
  });
});
