import type { EvaluationType, Term, TermStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  computeGeneralAverage,
  computeSubjectAverage,
} from "@/lib/grades/averages";

export interface DossierGradeItem {
  id: string;
  evaluationId: string;
  title: string;
  type: EvaluationType;
  date: string;
  coefficient: number;
  maxScore: number;
  score: number | null;
  isAbsent: boolean;
  comment: string | null;
  sourceClassId: string;
  sourceClassName: string;
}

export interface DossierSubjectItem {
  subjectId: string;
  subject: {
    id: string;
    nameFr: string;
    nameAr: string;
    nameEn: string;
    defaultCoefficient: number;
  };
  coefficient: number;
  teacher: {
    id: string;
    firstName: string;
    lastName: string;
    identifier: string;
  } | null;
  average: number | null;
  grades: DossierGradeItem[];
}

export interface StudentTermDossier {
  term: {
    id: string;
    code: Term["code"];
    status: TermStatus;
    academicYear: string;
  };
  activeClass: {
    id: string;
    name: string;
    level: string;
  } | null;
  subjects: DossierSubjectItem[];
  generalAverage: number | null;
}

export async function buildStudentTermDossier(
  schoolId: string,
  studentId: string,
  term: Pick<Term, "id" | "code" | "status" | "academicYear">
): Promise<StudentTermDossier> {
  const [activeEnrollment, gradeRows] = await Promise.all([
    prisma.studentEnrollment.findFirst({
      where: {
        studentId,
        academicYear: term.academicYear,
        isActive: true,
        class: { schoolId },
      },
      orderBy: { startDate: "desc" },
      select: {
        class: {
          select: {
            id: true,
            name: true,
            level: true,
            classSubjects: {
              include: {
                subject: true,
                teacher: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    identifier: true,
                  },
                },
              },
              orderBy: {
                subject: { nameFr: "asc" },
              },
            },
          },
        },
      },
    }),
    prisma.grade.findMany({
      where: {
        studentId,
        evaluation: {
          termId: term.id,
          classSubject: {
            class: { schoolId },
          },
        },
      },
      include: {
        evaluation: {
          include: {
            classSubject: {
              include: {
                subject: true,
                class: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
                teacher: {
                  select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    identifier: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: [{ evaluation: { date: "asc" } }, { createdAt: "asc" }],
    }),
  ]);

  const subjectMap = new Map<
    string,
    {
      subjectId: string;
      subject: DossierSubjectItem["subject"];
      coefficient: number;
      teacher: DossierSubjectItem["teacher"];
      grades: DossierGradeItem[];
    }
  >();

  // 1. Seed with subjects from student's current active class (authoritative coefficients)
  if (activeEnrollment) {
    for (const cs of activeEnrollment.class.classSubjects) {
      subjectMap.set(cs.subjectId, {
        subjectId: cs.subjectId,
        subject: {
          id: cs.subject.id,
          nameFr: cs.subject.nameFr,
          nameAr: cs.subject.nameAr,
          nameEn: cs.subject.nameEn,
          defaultCoefficient: cs.subject.defaultCoefficient,
        },
        coefficient: cs.coefficient,
        teacher: cs.teacher,
        grades: [],
      });
    }
  }

  // 2. Group ALL term grades strictly by Subject (preserving pre-transfer grades)
  for (const row of gradeRows) {
    const cs = row.evaluation.classSubject;
    const subId = cs.subjectId;
    let bucket = subjectMap.get(subId);

    if (!bucket) {
      bucket = {
        subjectId: subId,
        subject: {
          id: cs.subject.id,
          nameFr: cs.subject.nameFr,
          nameAr: cs.subject.nameAr,
          nameEn: cs.subject.nameEn,
          defaultCoefficient: cs.subject.defaultCoefficient,
        },
        coefficient: cs.coefficient,
        teacher: cs.teacher,
        grades: [],
      };
      subjectMap.set(subId, bucket);
    }

    bucket.grades.push({
      id: row.id,
      evaluationId: row.evaluationId,
      title: row.evaluation.title,
      type: row.evaluation.type,
      date: row.evaluation.date.toISOString(),
      coefficient: row.evaluation.coefficient,
      maxScore: row.evaluation.maxScore,
      score: row.score,
      isAbsent: row.isAbsent,
      comment: row.comment,
      sourceClassId: cs.classId,
      sourceClassName: cs.class.name,
    });
  }

  const subjects: DossierSubjectItem[] = Array.from(subjectMap.values())
    .sort((a, b) => a.subject.nameFr.localeCompare(b.subject.nameFr))
    .map((bucket) => ({
      ...bucket,
      average: computeSubjectAverage(
        bucket.grades.map((g) => ({
          score: g.score,
          isAbsent: g.isAbsent,
          maxScore: g.maxScore,
          coefficient: g.coefficient,
        })),
        term.status
      ),
    }));

  const generalAverage = computeGeneralAverage(
    subjects.map((s) => ({
      average: s.average,
      coefficient: s.coefficient,
    }))
  );

  return {
    term: {
      id: term.id,
      code: term.code,
      status: term.status,
      academicYear: term.academicYear,
    },
    activeClass: activeEnrollment
      ? {
          id: activeEnrollment.class.id,
          name: activeEnrollment.class.name,
          level: activeEnrollment.class.level,
        }
      : null,
    subjects,
    generalAverage,
  };
}
