import { describe, expect, it } from "vitest";
import type { AdminType, Role } from "@prisma/client";
import {
  evaluateMessagingPolicy,
  type MessagingPolicyContext,
  type RecipientTarget,
} from "@/lib/messaging/policy";

const SCHOOL_A = "school-a";
const SCHOOL_B = "school-b";

interface SenderSpec {
  id: string;
  schoolId: string;
  role: Role;
  adminType: AdminType | null;
}

function makeSender(
  role: Role,
  adminType: AdminType | null = null,
  schoolId = SCHOOL_A,
  id = `${role.toLowerCase()}-sender`
): SenderSpec {
  return { id, schoolId, role, adminType };
}

function userTarget(
  role: Role,
  adminType: AdminType | null = null,
  schoolId = SCHOOL_A,
  id = `${role.toLowerCase()}-target`
): RecipientTarget {
  return {
    kind: "USER",
    user: { id, schoolId, role, adminType },
  };
}

function classTarget(classId = "class-1", schoolId = SCHOOL_A): RecipientTarget {
  return {
    kind: "CLASS",
    classId,
    schoolId,
  };
}

describe("evaluateMessagingPolicy (Bloc 6 strict internal mail matrix)", () => {
  describe("STUDENT sender", () => {
    const student = makeSender("STUDENT");
    const studentCtx: MessagingPolicyContext = {
      senderStudentClassIds: new Set(["class-1"]),
    };

    it("forbids STUDENT -> STUDENT, PARENT, ADMIN (DIRECTION), and ADMIN (null)", () => {
      expect(
        evaluateMessagingPolicy(student, userTarget("STUDENT"), studentCtx)
      ).toBe(false);
      expect(
        evaluateMessagingPolicy(student, userTarget("PARENT"), studentCtx)
      ).toBe(false);
      expect(
        evaluateMessagingPolicy(
          student,
          userTarget("ADMIN", "DIRECTION"),
          studentCtx
        )
      ).toBe(false);
      expect(
        evaluateMessagingPolicy(student, userTarget("ADMIN", null), studentCtx)
      ).toBe(false);
    });

    it("forbids STUDENT -> CLASS broadcast (even own active class)", () => {
      expect(
        evaluateMessagingPolicy(student, classTarget("class-1"), studentCtx)
      ).toBe(false);
      expect(
        evaluateMessagingPolicy(student, classTarget("class-2"), studentCtx)
      ).toBe(false);
    });

    it("allows STUDENT -> ADMIN (VIE_SCOLAIRE)", () => {
      expect(
        evaluateMessagingPolicy(
          student,
          userTarget("ADMIN", "VIE_SCOLAIRE"),
          studentCtx
        )
      ).toBe(true);
    });

    it("allows STUDENT -> own assigned TEACHER and forbids unassigned TEACHER", () => {
      expect(
        evaluateMessagingPolicy(student, userTarget("TEACHER"), {
          senderStudentClassIds: new Set(["class-1"]),
          targetTeacherClassIds: new Set(["class-1", "class-2"]),
        })
      ).toBe(true);

      expect(
        evaluateMessagingPolicy(student, userTarget("TEACHER"), {
          senderStudentClassIds: new Set(["class-1"]),
          targetTeacherClassIds: new Set(["class-2"]),
        })
      ).toBe(false);

      expect(
        evaluateMessagingPolicy(student, userTarget("TEACHER"), {
          senderStudentClassIds: new Set(),
          targetTeacherClassIds: new Set(["class-1"]),
        })
      ).toBe(false);
    });
  });

  describe("PARENT sender", () => {
    const parent = makeSender("PARENT");
    const parentCtx: MessagingPolicyContext = {
      senderParentChildClassIds: new Set(["class-1", "class-3"]),
    };

    it("forbids PARENT -> STUDENT, PARENT, ADMIN (DIRECTION), ADMIN (null), and CLASS", () => {
      expect(
        evaluateMessagingPolicy(parent, userTarget("STUDENT"), parentCtx)
      ).toBe(false);
      expect(
        evaluateMessagingPolicy(parent, userTarget("PARENT"), parentCtx)
      ).toBe(false);
      expect(
        evaluateMessagingPolicy(
          parent,
          userTarget("ADMIN", "DIRECTION"),
          parentCtx
        )
      ).toBe(false);
      expect(
        evaluateMessagingPolicy(parent, userTarget("ADMIN", null), parentCtx)
      ).toBe(false);
      expect(
        evaluateMessagingPolicy(parent, classTarget("class-1"), parentCtx)
      ).toBe(false);
    });

    it("allows PARENT -> ADMIN (VIE_SCOLAIRE)", () => {
      expect(
        evaluateMessagingPolicy(
          parent,
          userTarget("ADMIN", "VIE_SCOLAIRE"),
          parentCtx
        )
      ).toBe(true);
    });

    it("allows PARENT -> linked child's assigned TEACHER and forbids unassigned TEACHER", () => {
      expect(
        evaluateMessagingPolicy(parent, userTarget("TEACHER"), {
          senderParentChildClassIds: new Set(["class-1", "class-3"]),
          targetTeacherClassIds: new Set(["class-3"]),
        })
      ).toBe(true);

      expect(
        evaluateMessagingPolicy(parent, userTarget("TEACHER"), {
          senderParentChildClassIds: new Set(["class-1"]),
          targetTeacherClassIds: new Set(["class-2"]),
        })
      ).toBe(false);
    });
  });

  describe("TEACHER sender", () => {
    const teacher = makeSender("TEACHER");
    const teacherClassIds = new Set(["class-1"]);

    it("allows TEACHER -> own CLASS broadcast and forbids other CLASS", () => {
      expect(
        evaluateMessagingPolicy(teacher, classTarget("class-1"), {
          senderTeacherClassIds: teacherClassIds,
        })
      ).toBe(true);
      expect(
        evaluateMessagingPolicy(teacher, classTarget("class-2"), {
          senderTeacherClassIds: teacherClassIds,
        })
      ).toBe(false);
    });

    it("allows TEACHER -> ADMIN (DIRECTION & VIE_SCOLAIRE) and colleague TEACHER", () => {
      expect(
        evaluateMessagingPolicy(teacher, userTarget("ADMIN", "DIRECTION"), {
          senderTeacherClassIds: teacherClassIds,
        })
      ).toBe(true);
      expect(
        evaluateMessagingPolicy(teacher, userTarget("ADMIN", "VIE_SCOLAIRE"), {
          senderTeacherClassIds: teacherClassIds,
        })
      ).toBe(true);
      expect(
        evaluateMessagingPolicy(teacher, userTarget("TEACHER"), {
          senderTeacherClassIds: teacherClassIds,
        })
      ).toBe(true);
    });

    it("allows TEACHER -> STUDENT in own class and forbids STUDENT in other class", () => {
      expect(
        evaluateMessagingPolicy(teacher, userTarget("STUDENT"), {
          senderTeacherClassIds: teacherClassIds,
          targetStudentClassIds: new Set(["class-1"]),
        })
      ).toBe(true);

      expect(
        evaluateMessagingPolicy(teacher, userTarget("STUDENT"), {
          senderTeacherClassIds: teacherClassIds,
          targetStudentClassIds: new Set(["class-2"]),
        })
      ).toBe(false);
    });

    it("allows TEACHER -> PARENT of student in own class and forbids unrelated PARENT", () => {
      expect(
        evaluateMessagingPolicy(teacher, userTarget("PARENT"), {
          senderTeacherClassIds: teacherClassIds,
          targetParentChildClassIds: new Set(["class-1", "class-2"]),
        })
      ).toBe(true);

      expect(
        evaluateMessagingPolicy(teacher, userTarget("PARENT"), {
          senderTeacherClassIds: teacherClassIds,
          targetParentChildClassIds: new Set(["class-2"]),
        })
      ).toBe(false);
    });
  });

  describe("ADMIN sender", () => {
    it.each<AdminType>(["DIRECTION", "VIE_SCOLAIRE"])(
      "allows ADMIN (%s) -> any USER or CLASS in the same school",
      (adminType) => {
        const admin = makeSender("ADMIN", adminType);
        expect(evaluateMessagingPolicy(admin, userTarget("STUDENT"), {})).toBe(
          true
        );
        expect(evaluateMessagingPolicy(admin, userTarget("PARENT"), {})).toBe(
          true
        );
        expect(evaluateMessagingPolicy(admin, userTarget("TEACHER"), {})).toBe(
          true
        );
        expect(
          evaluateMessagingPolicy(admin, userTarget("ADMIN", "DIRECTION"), {})
        ).toBe(true);
        expect(
          evaluateMessagingPolicy(
            admin,
            userTarget("ADMIN", "VIE_SCOLAIRE"),
            {}
          )
        ).toBe(true);
        expect(evaluateMessagingPolicy(admin, classTarget("class-1"), {})).toBe(
          true
        );
      }
    );
  });

  describe("Cross-school isolation", () => {
    const sharedCtx: MessagingPolicyContext = {
      senderTeacherClassIds: new Set(["class-1"]),
      senderStudentClassIds: new Set(["class-1"]),
      senderParentChildClassIds: new Set(["class-1"]),
      targetTeacherClassIds: new Set(["class-1"]),
      targetStudentClassIds: new Set(["class-1"]),
      targetParentChildClassIds: new Set(["class-1"]),
    };

    it.each<[Role, AdminType | null]>([
      ["ADMIN", "DIRECTION"],
      ["ADMIN", "VIE_SCOLAIRE"],
      ["TEACHER", null],
      ["STUDENT", null],
      ["PARENT", null],
    ])(
      "forbids %s (%s) from messaging USER or CLASS in another school",
      (role, adminType) => {
        const sender = makeSender(role, adminType, SCHOOL_A);
        expect(
          evaluateMessagingPolicy(
            sender,
            userTarget("ADMIN", "VIE_SCOLAIRE", SCHOOL_B),
            sharedCtx
          )
        ).toBe(false);
        expect(
          evaluateMessagingPolicy(
            sender,
            userTarget("TEACHER", null, SCHOOL_B),
            sharedCtx
          )
        ).toBe(false);
        expect(
          evaluateMessagingPolicy(
            sender,
            userTarget("STUDENT", null, SCHOOL_B),
            sharedCtx
          )
        ).toBe(false);
        expect(
          evaluateMessagingPolicy(
            sender,
            classTarget("class-1", SCHOOL_B),
            sharedCtx
          )
        ).toBe(false);
      }
    );
  });
});
