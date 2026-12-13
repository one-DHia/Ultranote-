import type { TermStatus } from "@prisma/client";

export interface GradeComputationInput {
  score: number | null;
  isAbsent: boolean;
  maxScore: number;
  coefficient: number;
}

export function computeSubjectAverage(
  grades: GradeComputationInput[],
  termStatus: TermStatus
): number | null {
  if (termStatus === "LOCKED") {
    return null;
  }

  let weightedSum = 0;
  let totalCoefficient = 0;

  for (const grade of grades) {
    if (
      !Number.isFinite(grade.coefficient) ||
      grade.coefficient <= 0 ||
      !Number.isFinite(grade.maxScore) ||
      grade.maxScore <= 0
    ) {
      continue;
    }

    if (grade.isAbsent || grade.score === null) {
      if (termStatus === "OPEN") {
        continue;
      }
      // CLOSED: unexcused/unrecovered evaluation absence counts as 0/20 with full coefficient
      weightedSum += 0;
      totalCoefficient += grade.coefficient;
      continue;
    }

    if (!Number.isFinite(grade.score)) {
      continue;
    }

    const normalized = (grade.score / grade.maxScore) * 20;
    weightedSum += normalized * grade.coefficient;
    totalCoefficient += grade.coefficient;
  }

  if (totalCoefficient <= 0) {
    return null;
  }

  const avg = weightedSum / totalCoefficient;
  return Math.round(avg * 100) / 100;
}

export function computeGeneralAverage(
  subjects: Array<{ average: number | null; coefficient: number }>
): number | null {
  let weightedSum = 0;
  let totalCoefficient = 0;

  for (const subject of subjects) {
    if (
      subject.average === null ||
      !Number.isFinite(subject.average) ||
      !Number.isFinite(subject.coefficient) ||
      subject.coefficient <= 0
    ) {
      continue;
    }

    weightedSum += subject.average * subject.coefficient;
    totalCoefficient += subject.coefficient;
  }

  if (totalCoefficient <= 0) {
    return null;
  }

  const avg = weightedSum / totalCoefficient;
  return Math.round(avg * 100) / 100;
}
