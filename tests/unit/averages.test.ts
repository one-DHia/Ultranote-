import { describe, expect, it } from "vitest";
import {
  computeGeneralAverage,
  computeSubjectAverage,
  type GradeComputationInput,
} from "@/lib/grades/averages";

describe("computeSubjectAverage", () => {
  it("computes weighted subject average in OPEN term", () => {
    const grades: GradeComputationInput[] = [
      { score: 15, isAbsent: false, maxScore: 20, coefficient: 1 },
      { score: 18, isAbsent: false, maxScore: 20, coefficient: 2 },
    ];

    expect(computeSubjectAverage(grades, "OPEN")).toBe(17);
  });

  it("normalizes scores from /10 and /40 onto /20 and rounds to 2 decimals", () => {
    const grades: GradeComputationInput[] = [
      // 8/10 -> 16/20 (coeff 1)
      { score: 8, isAbsent: false, maxScore: 10, coefficient: 1 },
      // 30/40 -> 15/20 (coeff 2)
      { score: 30, isAbsent: false, maxScore: 40, coefficient: 2 },
    ];

    // (16 * 1 + 15 * 2) / 3 = 46 / 3 = 15.3333... -> 15.33
    expect(computeSubjectAverage(grades, "OPEN")).toBe(15.33);
  });

  it("ignores unresolved isAbsent grades in OPEN term and counts them as 0/20 when CLOSED", () => {
    const grades: GradeComputationInput[] = [
      { score: 16, isAbsent: false, maxScore: 20, coefficient: 1 },
      { score: null, isAbsent: true, maxScore: 20, coefficient: 1 },
    ];

    expect(computeSubjectAverage(grades, "OPEN")).toBe(16);
    expect(computeSubjectAverage(grades, "CLOSED")).toBe(8);
  });

  it("weights unresolved isAbsent as 0/20 with its full evaluation coefficient in CLOSED term", () => {
    const grades: GradeComputationInput[] = [
      { score: 18, isAbsent: false, maxScore: 20, coefficient: 1 },
      { score: null, isAbsent: true, maxScore: 40, coefficient: 2 },
    ];

    expect(computeSubjectAverage(grades, "OPEN")).toBe(18);
    // (18 * 1 + 0 * 2) / 3 = 6
    expect(computeSubjectAverage(grades, "CLOSED")).toBe(6);
  });

  it("returns null for LOCKED term regardless of grades", () => {
    const grades: GradeComputationInput[] = [
      { score: 15, isAbsent: false, maxScore: 20, coefficient: 1 },
    ];

    expect(computeSubjectAverage(grades, "LOCKED")).toBeNull();
    expect(computeSubjectAverage([], "LOCKED")).toBeNull();
  });

  it("returns null for empty list in OPEN and CLOSED terms", () => {
    expect(computeSubjectAverage([], "OPEN")).toBeNull();
    expect(computeSubjectAverage([], "CLOSED")).toBeNull();
  });

  it("handles all-absent grades as null in OPEN and 0 in CLOSED", () => {
    const allAbsent: GradeComputationInput[] = [
      { score: null, isAbsent: true, maxScore: 20, coefficient: 1 },
      { score: null, isAbsent: true, maxScore: 10, coefficient: 2 },
    ];

    expect(computeSubjectAverage(allAbsent, "OPEN")).toBeNull();
    expect(computeSubjectAverage(allAbsent, "CLOSED")).toBe(0);
  });
});

describe("computeGeneralAverage", () => {
  it("weights subject averages by ClassSubject.coefficient, ignores null averages, and rounds to 2 decimals", () => {
    const result = computeGeneralAverage([
      { average: 16, coefficient: 4 },
      { average: 12.5, coefficient: 2 },
      { average: null, coefficient: 3 },
      { average: 14.25, coefficient: 1 },
    ]);

    // (16*4 + 12.5*2 + 14.25*1) / (4 + 2 + 1) = (64 + 25 + 14.25) / 7 = 103.25 / 7 = 14.75
    expect(result).toBe(14.75);
  });

  it("rounds repeating decimals to 2 decimal places", () => {
    const result = computeGeneralAverage([
      { average: 15, coefficient: 2 },
      { average: 14, coefficient: 1 },
    ]);

    // (30 + 14) / 3 = 44 / 3 = 14.6666... -> 14.67
    expect(result).toBe(14.67);
  });

  it("returns null when list is empty or all subject averages are null", () => {
    expect(computeGeneralAverage([])).toBeNull();
    expect(
      computeGeneralAverage([
        { average: null, coefficient: 4 },
        { average: null, coefficient: 2 },
      ])
    ).toBeNull();
  });
});
