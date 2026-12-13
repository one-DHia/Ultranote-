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
  GET as termsGet,
  PATCH as termsPatch,
} from "@/app/api/v1/admin/terms/route";
import {
  DELETE as evaluationsDelete,
  GET as evaluationsGet,
  PATCH as evaluationsPatch,
  POST as evaluationsPost,
} from "@/app/api/v1/evaluations/route";
import {
  GET as gradesGet,
  PATCH as gradesPatch,
  POST as gradesPost,
} from "@/app/api/v1/grades/route";
import { POST as transferPost } from "@/app/api/v1/admin/students/[id]/transfer/route";

const TEST_SCHOOL_NAME = "__test_bloc4_grades_terms_school__";
const TEST_ACADEMIC_YEAR = "2026-2027";
const TEST_PASS = "Bloc4TestPass123!";

const RESERVED_IDENTIFIERS = [
  "direction.bloc4.adm@ultranote.com",
  "viescolaire.bloc4.adm@ultranote.com",
  "teacher1.bloc4.prof@ultranote.com",
  "teacher2.bloc4.prof@ultranote.com",
  "student1.bloc4.stu@ultranote.com",
  "student2.bloc4.stu@ultranote.com",
  "unlinked.bloc4.stu@ultranote.com",
  "parent1.bloc4.par@ultranote.com",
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

interface SubjectReportRow {
  subjectId: string;
  coefficient: number;
  average: number | null;
  grades?: Array<{
    evaluationId?: string;
    score: number | null;
    isAbsent: boolean;
  }>;
  evaluations?: Array<{
    id?: string;
    evaluationId?: string;
    score?: number | null;
    isAbsent?: boolean;
    grade?: { score: number | null; isAbsent: boolean } | null;
  }>;
}

function extractSubjectReports(body: Record<string, unknown>): SubjectReportRow[] {
  if (Array.isArray(body.subjects)) {
    return body.subjects as SubjectReportRow[];
  }
  throw new Error(`Expected subjects array in grades response: ${JSON.stringify(body)}`);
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

describe("Bloc 4 integration: sequential trimesters, grades RBAC, weighted averages & transfer retention", () => {
  let schoolId = "";
  let directionCookie = "";
  let vieScolaireCookie = "";
  let teacher1Id = "";
  let teacher1Cookie = "";
  let teacher2Id = "";
  let teacher2Cookie = "";
  let student1Id = "";
  let student1Cookie = "";
  let student2Id = "";
  let student2Cookie = "";
  let unlinkedStudentId = "";
  let parentCookie = "";

  let classAId = "";
  let classBId = "";
  let mathSubjectId = "";
  let physicsSubjectId = "";
  let csClassAMathId = "";
  let csClassAPhysicsId = "";
  let csClassBMathId = "";
  let csClassBPhysicsId = "";

  let eval1Id = "";
  let eval2Id = "";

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

    const [
      directionAdmin,
      vieScolaireAdmin,
      teacher1,
      teacher2,
      student1,
      student2,
      unlinkedStudent,
      parent,
    ] = await Promise.all([
      prisma.user.create({
        data: {
          schoolId,
          role: "ADMIN",
          adminType: "DIRECTION",
          identifier: "direction.bloc4.adm@ultranote.com",
          passwordHash,
          firstName: "Direction",
          lastName: "Bloc4",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "ADMIN",
          adminType: "VIE_SCOLAIRE",
          identifier: "viescolaire.bloc4.adm@ultranote.com",
          passwordHash,
          firstName: "VieScolaire",
          lastName: "Bloc4",
          mustChangePassword: false,
        },
      }),
      prisma.user.create({
        data: {
          schoolId,
          role: "TEACHER",
          identifier: "teacher1.bloc4.prof@ultranote.com",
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
          identifier: "teacher2.bloc4.prof@ultranote.com",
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
          identifier: "student1.bloc4.stu@ultranote.com",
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
          identifier: "student2.bloc4.stu@ultranote.com",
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
          identifier: "unlinked.bloc4.stu@ultranote.com",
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
          identifier: "parent1.bloc4.par@ultranote.com",
          passwordHash,
          firstName: "Parent",
          lastName: "Bloc4",
          mustChangePassword: false,
        },
      }),
    ]);

    teacher1Id = teacher1.id;
    teacher2Id = teacher2.id;
    student1Id = student1.id;
    student2Id = student2.id;
    unlinkedStudentId = unlinkedStudent.id;

    // Deterministic createdAt timestamps so student1 is unambiguously first linked child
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

    // student1 and student2 start in Class A; unlinkedStudent is in Class B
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

    // Class A Math coeff = 4 (teacher1), Class B Math coeff = 6 (teacher2)
    // Class A Physics coeff = 2 (teacher2), Class B Physics coeff = 2 (teacher2)
    const [csAM, csAP, csBM, csBP] = await Promise.all([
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
          teacherId: teacher2Id,
          coefficient: 6,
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
    csClassAMathId = csAM.id;
    csClassAPhysicsId = csAP.id;
    csClassBMathId = csBM.id;
    csClassBPhysicsId = csBP.id;

    directionCookie = await loginAs(directionAdmin.identifier, TEST_PASS);
    vieScolaireCookie = await loginAs(vieScolaireAdmin.identifier, TEST_PASS);
    teacher1Cookie = await loginAs(teacher1.identifier, TEST_PASS);
    teacher2Cookie = await loginAs(teacher2.identifier, TEST_PASS);
    student1Cookie = await loginAs(student1.identifier, TEST_PASS);
    student2Cookie = await loginAs(student2.identifier, TEST_PASS);
    parentCookie = await loginAs(parent.identifier, TEST_PASS);
  });

  afterAll(async () => {
    await cleanupTestData();
    await prisma.$disconnect();
  });

  it("enforces sequential trimester locking while T1 is OPEN", async () => {
    const unauthTerms = await termsGet(
      jsonRequest("/api/v1/admin/terms", "GET")
    );
    expect(unauthTerms.status).toBe(401);

    const termsRes = await termsGet(
      jsonRequest("/api/v1/admin/terms", "GET", undefined, student1Cookie)
    );
    expect(termsRes.status).toBe(200);
    const termsBody = await termsRes.json();
    const termsList = (termsBody.terms ?? termsBody) as Array<{
      code: string;
      status: string;
    }>;
    expect(termsList.find((t) => t.code === "T1")?.status).toBe("OPEN");
    expect(termsList.find((t) => t.code === "T2")?.status).toBe("LOCKED");
    expect(termsList.find((t) => t.code === "T3")?.status).toBe("LOCKED");

    // Premature reads on T2 and T3 -> 403
    for (const lockedTerm of ["T2", "T3"]) {
      const gradesRes = await gradesGet(
        jsonRequest(
          `/api/v1/grades?term=${lockedTerm}`,
          "GET",
          undefined,
          student1Cookie
        )
      );
      expect(gradesRes.status).toBe(403);

      const evalsRes = await evaluationsGet(
        jsonRequest(
          `/api/v1/evaluations?term=${lockedTerm}`,
          "GET",
          undefined,
          teacher1Cookie
        )
      );
      expect(evalsRes.status).toBe(403);
    }

    // Premature evaluation creation on T2 -> 403
    const prematureEvalRes = await evaluationsPost(
      jsonRequest(
        "/api/v1/evaluations",
        "POST",
        {
          classSubjectId: csClassAMathId,
          termCode: "T2",
          title: "Premature T2 Eval",
          type: "TEST",
          coefficient: 1,
          maxScore: 20,
          date: "2027-01-15T08:00:00.000Z",
        },
        teacher1Cookie
      )
    );
    expect(prematureEvalRes.status).toBe(403);

    // Out-of-sequence OPEN on T3 (and T2) while T1 is OPEN -> 403
    const openT3Res = await termsPatch(
      jsonRequest(
        "/api/v1/admin/terms",
        "PATCH",
        { code: "T3", action: "OPEN" },
        directionCookie
      )
    );
    expect(openT3Res.status).toBe(403);

    const openT2Res = await termsPatch(
      jsonRequest(
        "/api/v1/admin/terms",
        "PATCH",
        { code: "T2", action: "OPEN" },
        directionCookie
      )
    );
    expect(openT2Res.status).toBe(403);
  });

  it("enforces strict read-only for ADMIN (DIRECTION & VIE_SCOLAIRE) and forbids non-TEACHER mutations on evaluations and grades", async () => {
    // Seed an evaluation directly or use a dummy id to confirm RBAC runs before/alongside lookup
    const unauthEval = await evaluationsPost(
      jsonRequest("/api/v1/evaluations", "POST", {
        classSubjectId: csClassAMathId,
        termCode: "T1",
        title: "Unauth Eval",
        type: "TEST",
        coefficient: 1,
        maxScore: 20,
        date: "2026-10-15T08:00:00.000Z",
      })
    );
    expect(unauthEval.status).toBe(401);

    const unauthGrade = await gradesPost(
      jsonRequest("/api/v1/grades", "POST", {
        evaluationId: "eval-placeholder",
        entries: [{ studentId: student1Id, score: 15, isAbsent: false }],
      })
    );
    expect(unauthGrade.status).toBe(401);

    for (const cookie of [
      directionCookie,
      vieScolaireCookie,
      student1Cookie,
      parentCookie,
    ]) {
      const postEvalRes = await evaluationsPost(
        jsonRequest(
          "/api/v1/evaluations",
          "POST",
          {
            classSubjectId: csClassAMathId,
            termCode: "T1",
            title: "Forbidden Eval",
            type: "TEST",
            coefficient: 1,
            maxScore: 20,
            date: "2026-10-15T08:00:00.000Z",
          },
          cookie
        )
      );
      expect(postEvalRes.status).toBe(403);

      const postGradeRes = await gradesPost(
        jsonRequest(
          "/api/v1/grades",
          "POST",
          {
            evaluationId: "eval-placeholder",
            entries: [{ studentId: student1Id, score: 15, isAbsent: false }],
          },
          cookie
        )
      );
      expect(postGradeRes.status).toBe(403);

      const patchGradeRes = await gradesPatch(
        jsonRequest(
          "/api/v1/grades",
          "PATCH",
          {
            evaluationId: "eval-placeholder",
            entries: [{ studentId: student1Id, score: 15, isAbsent: false }],
          },
          cookie
        )
      );
      expect(patchGradeRes.status).toBe(403);
    }

    // Non-admins cannot mutate terms -> 403
    for (const cookie of [teacher1Cookie, student1Cookie, parentCookie]) {
      const res = await termsPatch(
        jsonRequest(
          "/api/v1/admin/terms",
          "PATCH",
          { code: "T1", action: "CLOSE" },
          cookie
        )
      );
      expect(res.status).toBe(403);
    }
  });

  it("enforces teacher isolation across unassigned ClassSubjects", async () => {
    // teacher2 is NOT assigned to csClassAMathId (owned by teacher1)
    const createForeignEval = await evaluationsPost(
      jsonRequest(
        "/api/v1/evaluations",
        "POST",
        {
          classSubjectId: csClassAMathId,
          termCode: "T1",
          title: "Unauthorized Cross-Teacher Eval",
          type: "EXAM",
          coefficient: 2,
          maxScore: 20,
          date: "2026-10-18T08:00:00.000Z",
        },
        teacher2Cookie
      )
    );
    expect(createForeignEval.status).toBe(403);

    // Assigned teacher1 creates eval1 (coeff 1, /20) and eval2 (coeff 2, /40) on OPEN T1
    const eval1Res = await evaluationsPost(
      jsonRequest(
        "/api/v1/evaluations",
        "POST",
        {
          classSubjectId: csClassAMathId,
          termCode: "T1",
          title: "Devoir 1",
          type: "TEST",
          coefficient: 1,
          maxScore: 20,
          date: "2026-10-15T08:00:00.000Z",
        },
        teacher1Cookie
      )
    );
    expect(eval1Res.status).toBe(201);
    const eval1Body = await eval1Res.json();
    eval1Id = (eval1Body.evaluation ?? eval1Body).id;
    expect(eval1Id).toBeTruthy();

    const eval2Res = await evaluationsPost(
      jsonRequest(
        "/api/v1/evaluations",
        "POST",
        {
          classSubjectId: csClassAMathId,
          termCode: "T1",
          title: "Composition T1",
          type: "EXAM",
          coefficient: 2,
          maxScore: 40,
          date: "2026-11-20T08:00:00.000Z",
        },
        teacher1Cookie
      )
    );
    expect(eval2Res.status).toBe(201);
    const eval2Body = await eval2Res.json();
    eval2Id = (eval2Body.evaluation ?? eval2Body).id;
    expect(eval2Id).toBeTruthy();

    // Unassigned teacher2 cannot modify/delete eval1 or enter grades for eval1 or read csClassAMathId
    const patchForeignEval = await evaluationsPatch(
      jsonRequest(
        `/api/v1/evaluations?id=${eval1Id}`,
        "PATCH",
        { title: "Hacked" },
        teacher2Cookie
      )
    );
    expect(patchForeignEval.status).toBe(403);

    const deleteForeignEval = await evaluationsDelete(
      jsonRequest(
        `/api/v1/evaluations?id=${eval1Id}`,
        "DELETE",
        undefined,
        teacher2Cookie
      )
    );
    expect(deleteForeignEval.status).toBe(403);

    const foreignGradeRes = await gradesPost(
      jsonRequest(
        "/api/v1/grades",
        "POST",
        {
          evaluationId: eval1Id,
          entries: [{ studentId: student1Id, score: 19, isAbsent: false }],
        },
        teacher2Cookie
      )
    );
    expect(foreignGradeRes.status).toBe(403);

    const foreignReadRes = await gradesGet(
      jsonRequest(
        `/api/v1/grades?term=T1&classSubjectId=${csClassAMathId}`,
        "GET",
        undefined,
        teacher2Cookie
      )
    );
    expect(foreignReadRes.status).toBe(403);
  });

  it("ignores isAbsent in OPEN T1, then converts unresolved isAbsent to 0/20 on T1 CLOSE, unlocks T2, emits notifications, and freezes T1 writes", async () => {
    // Teacher1 enters eval1 (18/20, coeff 1) and eval2 (isAbsent: true, coeff 2, maxScore 40) for student1
    const gradeRes1 = await gradesPost(
      jsonRequest(
        "/api/v1/grades",
        "POST",
        {
          evaluationId: eval1Id,
          entries: [{ studentId: student1Id, score: 18, isAbsent: false }],
        },
        teacher1Cookie
      )
    );
    expect(gradeRes1.status).toBe(200);

    const gradeRes2 = await gradesPost(
      jsonRequest(
        "/api/v1/grades",
        "POST",
        {
          evaluationId: eval2Id,
          entries: [
            {
              studentId: student1Id,
              score: null,
              isAbsent: true,
              comment: "Absent au devoir",
            },
          ],
        },
        teacher1Cookie
      )
    );
    expect(gradeRes2.status).toBe(200);

    // While T1 is OPEN: isAbsent is ignored -> student1 Math average === 18
    const studentOpenRes = await gradesGet(
      jsonRequest("/api/v1/grades?term=T1", "GET", undefined, student1Cookie)
    );
    expect(studentOpenRes.status).toBe(200);
    const studentOpenBody = await studentOpenRes.json();
    const openSubjects = extractSubjectReports(studentOpenBody);
    const openMath = openSubjects.find((s) => s.subjectId === mathSubjectId);
    expect(openMath).toBeDefined();
    expect(openMath?.average).toBe(18);
    expect(studentOpenBody.generalAverage).toBe(18);

    // Parent defaults to first linked child (student1) and gets 403 on unlinked student
    const parentDefaultRes = await gradesGet(
      jsonRequest("/api/v1/grades?term=T1", "GET", undefined, parentCookie)
    );
    expect(parentDefaultRes.status).toBe(200);
    const parentDefaultBody = await parentDefaultRes.json();
    expect(parentDefaultBody.generalAverage).toBe(18);

    const parentUnlinkedRes = await gradesGet(
      jsonRequest(
        `/api/v1/grades?term=T1&studentId=${unlinkedStudentId}`,
        "GET",
        undefined,
        parentCookie
      )
    );
    expect(parentUnlinkedRes.status).toBe(403);

    // Student cannot read another student's grades -> 403
    const studentOtherRes = await gradesGet(
      jsonRequest(
        `/api/v1/grades?term=T1&studentId=${student2Id}`,
        "GET",
        undefined,
        student1Cookie
      )
    );
    expect(studentOtherRes.status).toBe(403);

    // Admin (DIRECTION & VIE_SCOLAIRE) can read student1's grades
    for (const adminCookie of [directionCookie, vieScolaireCookie]) {
      const adminReadRes = await gradesGet(
        jsonRequest(
          `/api/v1/grades?term=T1&studentId=${student1Id}`,
          "GET",
          undefined,
          adminCookie
        )
      );
      expect(adminReadRes.status).toBe(200);
      const adminReadBody = await adminReadRes.json();
      expect(adminReadBody.generalAverage).toBe(18);
    }

    // Close T1 via Admin
    const closeT1Res = await termsPatch(
      jsonRequest(
        "/api/v1/admin/terms",
        "PATCH",
        { code: "T1", action: "CLOSE" },
        directionCookie
      )
    );
    expect(closeT1Res.status).toBe(200);

    // Verify DB state: T1=CLOSED, T2=OPEN, T3=LOCKED
    const dbTerms = await prisma.term.findMany({
      where: { schoolId, academicYear: TEST_ACADEMIC_YEAR },
    });
    expect(dbTerms.find((t) => t.code === "T1")?.status).toBe("CLOSED");
    expect(dbTerms.find((t) => t.code === "T2")?.status).toBe("OPEN");
    expect(dbTerms.find((t) => t.code === "T3")?.status).toBe("LOCKED");

    // Notifications emitted for TERM_CLOSED, RESULTS_PUBLISHED, and TERM_OPENED
    const notifications = await prisma.notification.findMany({
      where: { schoolId, targetUserId: student1Id },
    });
    const eventTypes = new Set(notifications.map((n) => n.eventType));
    expect(eventTypes.has("TERM_CLOSED")).toBe(true);
    expect(eventTypes.has("RESULTS_PUBLISHED")).toBe(true);
    expect(eventTypes.has("TERM_OPENED")).toBe(true);

    // Now that T1 is CLOSED: unresolved isAbsent (coeff 2) counts as 0/20!
    // (18 * 1 + 0 * 2) / (1 + 2) = 18 / 3 = 6
    const studentClosedRes = await gradesGet(
      jsonRequest("/api/v1/grades?term=T1", "GET", undefined, student1Cookie)
    );
    expect(studentClosedRes.status).toBe(200);
    const studentClosedBody = await studentClosedRes.json();
    const closedMath = extractSubjectReports(studentClosedBody).find(
      (s) => s.subjectId === mathSubjectId
    );
    expect(closedMath?.average).toBe(6);
    expect(studentClosedBody.generalAverage).toBe(6);

    // T2 is now OPEN and readable; T3 remains LOCKED (403)
    const t2ReadRes = await gradesGet(
      jsonRequest("/api/v1/grades?term=T2", "GET", undefined, student1Cookie)
    );
    expect(t2ReadRes.status).toBe(200);

    const t3ReadRes = await gradesGet(
      jsonRequest("/api/v1/grades?term=T3", "GET", undefined, student1Cookie)
    );
    expect(t3ReadRes.status).toBe(403);

    // Writes to CLOSED T1 are rejected with 403
    const writeClosedEvalRes = await evaluationsPost(
      jsonRequest(
        "/api/v1/evaluations",
        "POST",
        {
          classSubjectId: csClassAMathId,
          termCode: "T1",
          title: "Late Eval",
          type: "TEST",
          coefficient: 1,
          maxScore: 20,
          date: "2026-11-25T08:00:00.000Z",
        },
        teacher1Cookie
      )
    );
    expect(writeClosedEvalRes.status).toBe(403);

    const writeClosedGradeRes = await gradesPost(
      jsonRequest(
        "/api/v1/grades",
        "POST",
        {
          evaluationId: eval2Id,
          entries: [{ studentId: student1Id, score: 14, isAbsent: false }],
        },
        teacher1Cookie
      )
    );
    expect(writeClosedGradeRes.status).toBe(403);

    const patchClosedGradeRes = await gradesPatch(
      jsonRequest(
        "/api/v1/grades",
        "PATCH",
        {
          evaluationId: eval2Id,
          entries: [{ studentId: student1Id, score: 14, isAbsent: false }],
        },
        teacher1Cookie
      )
    );
    expect(patchClosedGradeRes.status).toBe(403);
  });

  it("reopening T1 reverts T2 from OPEN to LOCKED", async () => {
    const reopenT1Res = await termsPatch(
      jsonRequest(
        "/api/v1/admin/terms",
        "PATCH",
        { code: "T1", action: "OPEN" },
        directionCookie
      )
    );
    expect(reopenT1Res.status).toBe(200);

    const dbTerms = await prisma.term.findMany({
      where: { schoolId, academicYear: TEST_ACADEMIC_YEAR },
    });
    expect(dbTerms.find((t) => t.code === "T1")?.status).toBe("OPEN");
    expect(dbTerms.find((t) => t.code === "T2")?.status).toBe("LOCKED");
    expect(dbTerms.find((t) => t.code === "T3")?.status).toBe("LOCKED");

    // T2 is locked again -> 403
    const t2LockedRes = await gradesGet(
      jsonRequest("/api/v1/grades?term=T2", "GET", undefined, student1Cookie)
    );
    expect(t2LockedRes.status).toBe(403);
  });

  it("preserves T1 grades across mid-year class transfer, aggregates under a single Subject row weighted by new ClassSubject coefficient, and blocks old-class grade entry", async () => {
    // While T1 is OPEN, student2 (currently in Class A) earns:
    // - Math in Class A (coeff 4): eval1 (coeff 1, /20) -> 12/20
    // - Physics in Class A (coeff 2): physicsEval (coeff 1, /20) -> 10/20
    const mathGradeARes = await gradesPost(
      jsonRequest(
        "/api/v1/grades",
        "POST",
        {
          evaluationId: eval1Id,
          entries: [{ studentId: student2Id, score: 12, isAbsent: false }],
        },
        teacher1Cookie
      )
    );
    expect(mathGradeARes.status).toBe(200);

    const physEvalARes = await evaluationsPost(
      jsonRequest(
        "/api/v1/evaluations",
        "POST",
        {
          classSubjectId: csClassAPhysicsId,
          termCode: "T1",
          title: "Physique Class A",
          type: "TEST",
          coefficient: 1,
          maxScore: 20,
          date: "2026-10-20T08:00:00.000Z",
        },
        teacher2Cookie
      )
    );
    expect(physEvalARes.status).toBe(201);
    const physEvalAId = ((await physEvalARes.json()).evaluation ?? {}).id;

    const physGradeARes = await gradesPost(
      jsonRequest(
        "/api/v1/grades",
        "POST",
        {
          evaluationId: physEvalAId,
          entries: [{ studentId: student2Id, score: 10, isAbsent: false }],
        },
        teacher2Cookie
      )
    );
    expect(physGradeARes.status).toBe(200);

    // Transfer student2 from Class A -> Class B (where Math coeff = 6, Physics coeff = 2)
    const transferRes = await transferPost(
      jsonRequest(
        `/api/v1/admin/students/${student2Id}/transfer`,
        "POST",
        { targetClassId: classBId },
        directionCookie
      ),
      { params: Promise.resolve({ id: student2Id }) }
    );
    expect(transferRes.status).toBe(200);

    // Class A Math teacher1 attempting to enter a new grade for transferred-out student2 -> 400 or 403
    const oldClassGradeRes = await gradesPost(
      jsonRequest(
        "/api/v1/grades",
        "POST",
        {
          evaluationId: eval2Id,
          entries: [{ studentId: student2Id, score: 15, isAbsent: false }],
        },
        teacher1Cookie
      )
    );
    expect([400, 403]).toContain(oldClassGradeRes.status);

    // Class B Math teacher2 creates a T1 Math evaluation (coeff 1, /20) and enters 18/20 for student2
    const mathEvalBRes = await evaluationsPost(
      jsonRequest(
        "/api/v1/evaluations",
        "POST",
        {
          classSubjectId: csClassBMathId,
          termCode: "T1",
          title: "Devoir Math Class B",
          type: "TEST",
          coefficient: 1,
          maxScore: 20,
          date: "2026-11-10T08:00:00.000Z",
        },
        teacher2Cookie
      )
    );
    expect(mathEvalBRes.status).toBe(201);
    const mathEvalBBody = await mathEvalBRes.json();
    const mathEvalBId = (mathEvalBBody.evaluation ?? mathEvalBBody).id;

    const mathGradeBRes = await gradesPost(
      jsonRequest(
        "/api/v1/grades",
        "POST",
        {
          evaluationId: mathEvalBId,
          entries: [{ studentId: student2Id, score: 18, isAbsent: false }],
        },
        teacher2Cookie
      )
    );
    expect(mathGradeBRes.status).toBe(200);

    // Also create a Physics evaluation in Class B (not yet graded for student2) to confirm no duplicate Physics row
    const physEvalBRes = await evaluationsPost(
      jsonRequest(
        "/api/v1/evaluations",
        "POST",
        {
          classSubjectId: csClassBPhysicsId,
          termCode: "T1",
          title: "Physique Class B",
          type: "TEST",
          coefficient: 1,
          maxScore: 20,
          date: "2026-11-12T08:00:00.000Z",
        },
        teacher2Cookie
      )
    );
    expect(physEvalBRes.status).toBe(201);

    // GET /api/v1/grades?term=T1 for student2:
    // - Math has ONE subject row combining 12/20 (coeff 1) + 18/20 (coeff 1) = 15/20, weighted by current Class B coeff = 6!
    // - Physics has ONE subject row with 10/20, weighted by current Class B coeff = 2!
    // - General average = (15 * 6 + 10 * 2) / (6 + 2) = (90 + 20) / 8 = 110 / 8 = 13.75
    const student2GradesRes = await gradesGet(
      jsonRequest("/api/v1/grades?term=T1", "GET", undefined, student2Cookie)
    );
    expect(student2GradesRes.status).toBe(200);
    const student2GradesBody = await student2GradesRes.json();
    const subjects = extractSubjectReports(student2GradesBody);

    const mathRows = subjects.filter((s) => s.subjectId === mathSubjectId);
    const physicsRows = subjects.filter((s) => s.subjectId === physicsSubjectId);
    expect(mathRows).toHaveLength(1);
    expect(physicsRows).toHaveLength(1);

    expect(mathRows[0].coefficient).toBe(6);
    expect(mathRows[0].average).toBe(15);
    expect(physicsRows[0].coefficient).toBe(2);
    expect(physicsRows[0].average).toBe(10);
    expect(student2GradesBody.generalAverage).toBe(13.75);

    // Parent selecting student2 explicitly sees the same aggregated report
    const parentChild2Res = await gradesGet(
      jsonRequest(
        `/api/v1/grades?term=T1&studentId=${student2Id}`,
        "GET",
        undefined,
        parentCookie
      )
    );
    expect(parentChild2Res.status).toBe(200);
    const parentChild2Body = await parentChild2Res.json();
    expect(parentChild2Body.generalAverage).toBe(13.75);
  });

  it("enforces 409 conflict when reopening an earlier term whose downstream term is already CLOSED", async () => {
    // Re-close T1 -> T2 becomes OPEN
    const closeT1Again = await termsPatch(
      jsonRequest(
        "/api/v1/admin/terms",
        "PATCH",
        { code: "T1", action: "CLOSE" },
        directionCookie
      )
    );
    expect(closeT1Again.status).toBe(200);

    // Close T2 -> T2 becomes CLOSED and T3 becomes OPEN
    const closeT2 = await termsPatch(
      jsonRequest(
        "/api/v1/admin/terms",
        "PATCH",
        { code: "T2", action: "CLOSE" },
        directionCookie
      )
    );
    expect(closeT2.status).toBe(200);

    // Reopening T1 while T2 is CLOSED -> 409 Conflict
    const reopenT1Conflict = await termsPatch(
      jsonRequest(
        "/api/v1/admin/terms",
        "PATCH",
        { code: "T1", action: "OPEN" },
        directionCookie
      )
    );
    expect(reopenT1Conflict.status).toBe(409);

    // Reopening T2 while T3 is OPEN reverts T3 -> LOCKED (200)
    const reopenT2Ok = await termsPatch(
      jsonRequest(
        "/api/v1/admin/terms",
        "PATCH",
        { code: "T2", action: "OPEN" },
        directionCookie
      )
    );
    expect(reopenT2Ok.status).toBe(200);

    const dbTermsAfterReopenT2 = await prisma.term.findMany({
      where: { schoolId, academicYear: TEST_ACADEMIC_YEAR },
    });
    expect(dbTermsAfterReopenT2.find((t) => t.code === "T2")?.status).toBe("OPEN");
    expect(dbTermsAfterReopenT2.find((t) => t.code === "T3")?.status).toBe("LOCKED");

    // Re-close T2 -> T3 OPEN, then close T3 -> T3 CLOSED, then reopening T2 -> 409 Conflict
    expect(
      (
        await termsPatch(
          jsonRequest(
            "/api/v1/admin/terms",
            "PATCH",
            { code: "T2", action: "CLOSE" },
            directionCookie
          )
        )
      ).status
    ).toBe(200);

    expect(
      (
        await termsPatch(
          jsonRequest(
            "/api/v1/admin/terms",
            "PATCH",
            { code: "T3", action: "CLOSE" },
            directionCookie
          )
        )
      ).status
    ).toBe(200);

    const reopenT2Conflict = await termsPatch(
      jsonRequest(
        "/api/v1/admin/terms",
        "PATCH",
        { code: "T2", action: "OPEN" },
        directionCookie
      )
    );
    expect(reopenT2Conflict.status).toBe(409);
  });
});
