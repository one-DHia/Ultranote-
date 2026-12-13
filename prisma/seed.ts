import { PrismaClient, Role, AdminType, SchoolType, TermCode, TermStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEMO_PASSWORD = "Ultranote2026!";

async function main() {
  const academicYear = "2026-2027";
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  let school = await prisma.school.findFirst({
    where: { name: "Lycée El Mokrani", academicYear },
  });

  if (!school) {
    school = await prisma.school.create({
      data: {
        name: "Lycée El Mokrani",
        type: SchoolType.PRIVATE,
        academicYear,
      },
    });
  }

  // Sequential trimester initial state: T1=OPEN, T2=LOCKED, T3=LOCKED
  const termSpecs: Array<{ code: TermCode; status: TermStatus; openedAt: Date | null }> = [
    { code: TermCode.T1, status: TermStatus.OPEN, openedAt: new Date() },
    { code: TermCode.T2, status: TermStatus.LOCKED, openedAt: null },
    { code: TermCode.T3, status: TermStatus.LOCKED, openedAt: null },
  ];

  for (const spec of termSpecs) {
    await prisma.term.upsert({
      where: {
        schoolId_academicYear_code: {
          schoolId: school.id,
          academicYear,
          code: spec.code,
        },
      },
      update: {},
      create: {
        schoolId: school.id,
        academicYear,
        code: spec.code,
        status: spec.status,
        openedAt: spec.openedAt,
      },
    });
  }

  // Admins (DIRECTION & VIE_SCOLAIRE)
  await prisma.user.upsert({
    where: { identifier: "rachid.saadi.adm@ultranote.com" },
    update: {},
    create: {
      schoolId: school.id,
      role: Role.ADMIN,
      adminType: AdminType.DIRECTION,
      identifier: "rachid.saadi.adm@ultranote.com",
      passwordHash,
      firstName: "Rachid",
      lastName: "Saadi",
      locale: "fr",
      mustChangePassword: false,
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { identifier: "nadia.khelifi.adm@ultranote.com" },
    update: {},
    create: {
      schoolId: school.id,
      role: Role.ADMIN,
      adminType: AdminType.VIE_SCOLAIRE,
      identifier: "nadia.khelifi.adm@ultranote.com",
      passwordHash,
      firstName: "Nadia",
      lastName: "Khelifi",
      locale: "fr",
      mustChangePassword: false,
      isActive: true,
    },
  });

  // Teachers
  const teacherPhysics = await prisma.user.upsert({
    where: { identifier: "amine.benali.prof@ultranote.com" },
    update: {},
    create: {
      schoolId: school.id,
      role: Role.TEACHER,
      adminType: null,
      identifier: "amine.benali.prof@ultranote.com",
      passwordHash,
      firstName: "Amine",
      lastName: "Benali",
      locale: "fr",
      mustChangePassword: false,
      isActive: true,
    },
  });

  const teacherMath = await prisma.user.upsert({
    where: { identifier: "karim.meziane.prof@ultranote.com" },
    update: {},
    create: {
      schoolId: school.id,
      role: Role.TEACHER,
      adminType: null,
      identifier: "karim.meziane.prof@ultranote.com",
      passwordHash,
      firstName: "Karim",
      lastName: "Meziane",
      locale: "fr",
      mustChangePassword: false,
      isActive: true,
    },
  });

  // Classes
  const class3AS1 = await prisma.class.upsert({
    where: {
      schoolId_name_academicYear: {
        schoolId: school.id,
        name: "3AS-SE1",
        academicYear,
      },
    },
    update: {},
    create: {
      schoolId: school.id,
      name: "3AS-SE1",
      level: "3AS",
      academicYear,
    },
  });

  const class3AS2 = await prisma.class.upsert({
    where: {
      schoolId_name_academicYear: {
        schoolId: school.id,
        name: "3AS-SE2",
        academicYear,
      },
    },
    update: {},
    create: {
      schoolId: school.id,
      name: "3AS-SE2",
      level: "3AS",
      academicYear,
    },
  });

  // Subjects
  const subjectMath = await prisma.subject.upsert({
    where: {
      schoolId_nameFr: {
        schoolId: school.id,
        nameFr: "Mathématiques",
      },
    },
    update: {},
    create: {
      schoolId: school.id,
      nameFr: "Mathématiques",
      nameAr: "الرياضيات",
      nameEn: "Mathematics",
      defaultCoefficient: 5,
    },
  });

  const subjectPhysics = await prisma.subject.upsert({
    where: {
      schoolId_nameFr: {
        schoolId: school.id,
        nameFr: "Sciences Physiques",
      },
    },
    update: {},
    create: {
      schoolId: school.id,
      nameFr: "Sciences Physiques",
      nameAr: "العلوم الفيزيائية",
      nameEn: "Physics",
      defaultCoefficient: 4,
    },
  });

  const subjectArabic = await prisma.subject.upsert({
    where: {
      schoolId_nameFr: {
        schoolId: school.id,
        nameFr: "Langue Arabe",
      },
    },
    update: {},
    create: {
      schoolId: school.id,
      nameFr: "Langue Arabe",
      nameAr: "اللغة العربية",
      nameEn: "Arabic Language",
      defaultCoefficient: 3,
    },
  });

  // ClassSubject assignments
  const assignments = [
    { classId: class3AS1.id, subjectId: subjectMath.id, teacherId: teacherMath.id, coefficient: 5 },
    { classId: class3AS1.id, subjectId: subjectPhysics.id, teacherId: teacherPhysics.id, coefficient: 4 },
    { classId: class3AS1.id, subjectId: subjectArabic.id, teacherId: teacherPhysics.id, coefficient: 3 },
    { classId: class3AS2.id, subjectId: subjectMath.id, teacherId: teacherMath.id, coefficient: 5 },
    { classId: class3AS2.id, subjectId: subjectPhysics.id, teacherId: teacherPhysics.id, coefficient: 4 },
  ];

  for (const item of assignments) {
    await prisma.classSubject.upsert({
      where: {
        classId_subjectId: {
          classId: item.classId,
          subjectId: item.subjectId,
        },
      },
      update: {
        teacherId: item.teacherId,
        coefficient: item.coefficient,
      },
      create: item,
    });
  }

  // Students
  const student1 = await prisma.user.upsert({
    where: { identifier: "yasmine.mansouri.stu@ultranote.com" },
    update: {},
    create: {
      schoolId: school.id,
      role: Role.STUDENT,
      adminType: null,
      identifier: "yasmine.mansouri.stu@ultranote.com",
      passwordHash,
      firstName: "Yasmine",
      lastName: "Mansouri",
      locale: "fr",
      mustChangePassword: false,
      isActive: true,
    },
  });

  const student2 = await prisma.user.upsert({
    where: { identifier: "adam.mansouri.stu@ultranote.com" },
    update: {},
    create: {
      schoolId: school.id,
      role: Role.STUDENT,
      adminType: null,
      identifier: "adam.mansouri.stu@ultranote.com",
      passwordHash,
      firstName: "Adam",
      lastName: "Mansouri",
      locale: "fr",
      mustChangePassword: false,
      isActive: true,
    },
  });

  const enrollments = [
    { studentId: student1.id, classId: class3AS1.id },
    { studentId: student2.id, classId: class3AS2.id },
  ];

  for (const enr of enrollments) {
    const existingEnrollment = await prisma.studentEnrollment.findFirst({
      where: {
        studentId: enr.studentId,
        academicYear,
        isActive: true,
      },
    });
    if (!existingEnrollment) {
      await prisma.studentEnrollment.create({
        data: {
          studentId: enr.studentId,
          classId: enr.classId,
          academicYear,
          isActive: true,
        },
      });
    }
  }

  // Parent + links
  const parent = await prisma.user.upsert({
    where: { identifier: "fatima.mansouri.par@ultranote.com" },
    update: {},
    create: {
      schoolId: school.id,
      role: Role.PARENT,
      adminType: null,
      identifier: "fatima.mansouri.par@ultranote.com",
      passwordHash,
      firstName: "Fatima",
      lastName: "Mansouri",
      locale: "fr",
      mustChangePassword: false,
      isActive: true,
    },
  });

  for (const stu of [student1, student2]) {
    await prisma.parentStudent.upsert({
      where: {
        parentId_studentId: {
          parentId: parent.id,
          studentId: stu.id,
        },
      },
      update: {},
      create: {
        parentId: parent.id,
        studentId: stu.id,
      },
    });
  }

  console.log(
    `Seeded school "${school.name}" (${academicYear}) with demo accounts (password: ${DEMO_PASSWORD}).`
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
