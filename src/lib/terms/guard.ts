import type { Prisma, Term, TermCode } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/auth/rbac";

type DbClient = Prisma.TransactionClient | typeof prisma;

export async function assertTermAccessible(
  schoolId: string,
  termCode: TermCode,
  mode: "read" | "write",
  academicYear?: string,
  db: DbClient = prisma
): Promise<Term> {
  let resolvedAcademicYear = academicYear;
  if (!resolvedAcademicYear) {
    const school = await db.school.findUnique({
      where: { id: schoolId },
      select: { academicYear: true },
    });
    if (!school) {
      throw new ApiError(404, "NOT_FOUND", "School not found");
    }
    resolvedAcademicYear = school.academicYear;
  }

  const terms = await db.term.findMany({
    where: {
      schoolId,
      academicYear: resolvedAcademicYear,
    },
  });

  const termByCode = new Map<TermCode, Term>(
    terms.map((term) => [term.code, term])
  );

  const t1 = termByCode.get("T1");
  const t2 = termByCode.get("T2");
  const targetTerm = termByCode.get(termCode);

  if (termCode === "T2" && (!t1 || t1.status !== "CLOSED")) {
    throw new ApiError(
      403,
      "TERM_LOCKED",
      "T1 must be CLOSED before accessing T2"
    );
  }

  if (
    termCode === "T3" &&
    (!t1 || t1.status !== "CLOSED" || !t2 || t2.status !== "CLOSED")
  ) {
    throw new ApiError(
      403,
      "TERM_LOCKED",
      "T1 and T2 must be CLOSED before accessing T3"
    );
  }

  if (!targetTerm) {
    throw new ApiError(
      404,
      "NOT_FOUND",
      `Trimester ${termCode} not found for academic year ${resolvedAcademicYear}`
    );
  }

  if (targetTerm.status === "LOCKED") {
    throw new ApiError(
      403,
      "TERM_LOCKED",
      `Trimester ${termCode} is locked`
    );
  }

  if (targetTerm.status === "CLOSED" && mode === "write") {
    throw new ApiError(
      403,
      "TERM_CLOSED",
      `Cannot modify data in closed trimester ${termCode}`
    );
  }

  return targetTerm;
}
