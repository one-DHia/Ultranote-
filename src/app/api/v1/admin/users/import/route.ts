import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { parseJsonBodyNoUploads } from "@/lib/api/guards";
import { generateTemporaryPassword, hashPassword } from "@/lib/auth/password";
import { ApiError, jsonError, requireSession } from "@/lib/auth/rbac";
import {
  generateIdentifier,
  normalizeCustomIdentifier,
  validateCustomIdentifier,
} from "@/lib/accounts/identifier";
import { parseStudentCsv, type CsvStudentRow } from "@/lib/accounts/csv-import";

const USER_PUBLIC_SELECT = {
  id: true,
  schoolId: true,
  role: true,
  adminType: true,
  identifier: true,
  firstName: true,
  lastName: true,
  locale: true,
  mustChangePassword: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

const importRowSchema = z.object({
  rowNumber: z.number().int().positive().optional(),
  firstName: z.string().trim().min(1),
  lastName: z.string().trim().min(1),
  className: z.string().trim().min(1),
  customIdentifier: z.string().trim().min(1).optional(),
});

const importBodySchema = z.union([
  z.object({ csv: z.string().min(1) }),
  z.object({ rows: z.array(importRowSchema).min(1) }),
]);

interface ImportConflict {
  rowNumber: number;
  firstName: string;
  lastName: string;
  identifier: string;
  reason: "DUPLICATE_IN_CSV" | "DUPLICATE_IN_DB";
}

export async function POST(req: Request) {
  try {
    const session = await requireSession(req, ["ADMIN"]);
    const body = await parseJsonBodyNoUploads(req, importBodySchema);

    const parsedRows: CsvStudentRow[] =
      "csv" in body
        ? parseStudentCsv(body.csv)
        : body.rows.map((r, index) => ({
            rowNumber: r.rowNumber ?? index + 1,
            firstName: r.firstName,
            lastName: r.lastName,
            className: r.className,
            ...(r.customIdentifier ? { customIdentifier: r.customIdentifier } : {}),
          }));

    if (parsedRows.length === 0) {
      throw new ApiError(400, "EMPTY_CSV", "No student rows found to import");
    }

    const prepared = parsedRows.map((row) => {
      let identifier: string;
      if (row.customIdentifier) {
        if (!validateCustomIdentifier(row.customIdentifier, "STUDENT")) {
          throw new ApiError(
            400,
            "INVALID_IDENTIFIER",
            `Row ${row.rowNumber}: invalid custom identifier "${row.customIdentifier}"`,
            { rowNumber: row.rowNumber, identifier: row.customIdentifier }
          );
        }
        identifier = normalizeCustomIdentifier(row.customIdentifier);
      } else {
        identifier = generateIdentifier(row.firstName, row.lastName, "STUDENT");
      }

      return {
        ...row,
        identifier,
      };
    });

    const conflicts: ImportConflict[] = [];
    const seenInBatch = new Map<string, number>();

    for (const item of prepared) {
      const firstRow = seenInBatch.get(item.identifier);
      if (firstRow !== undefined) {
        conflicts.push({
          rowNumber: item.rowNumber,
          firstName: item.firstName,
          lastName: item.lastName,
          identifier: item.identifier,
          reason: "DUPLICATE_IN_CSV",
        });
      } else {
        seenInBatch.set(item.identifier, item.rowNumber);
      }
    }

    const uniqueIdentifiers = Array.from(seenInBatch.keys());
    const existingUsers = await prisma.user.findMany({
      where: { identifier: { in: uniqueIdentifiers } },
      select: { identifier: true },
    });
    const existingSet = new Set(existingUsers.map((u) => u.identifier));

    for (const item of prepared) {
      if (existingSet.has(item.identifier)) {
        conflicts.push({
          rowNumber: item.rowNumber,
          firstName: item.firstName,
          lastName: item.lastName,
          identifier: item.identifier,
          reason: "DUPLICATE_IN_DB",
        });
      }
    }

    if (conflicts.length > 0) {
      throw new ApiError(
        409,
        "DUPLICATE_IDENTIFIER",
        "Duplicate student identifiers detected during CSV import",
        {
          conflicts,
          identifier: conflicts[0].identifier,
        }
      );
    }

    const [school, schoolClasses] = await Promise.all([
      prisma.school.findUnique({
        where: { id: session.schoolId },
        select: { academicYear: true },
      }),
      prisma.class.findMany({
        where: { schoolId: session.schoolId },
        select: { id: true, name: true, academicYear: true },
      }),
    ]);

    const classByName = new Map<string, { id: string; name: string; academicYear: string }>();
    for (const cls of schoolClasses) {
      const key = cls.name.trim().toLowerCase();
      const existingCls = classByName.get(key);
      if (!existingCls || (school && cls.academicYear === school.academicYear)) {
        classByName.set(key, cls);
      }
    }

    const missingClasses = new Set<string>();
    const resolvedRows = prepared.map((item) => {
      const cls = classByName.get(item.className.trim().toLowerCase());
      if (!cls) {
        missingClasses.add(item.className);
      }
      return { ...item, targetClass: cls };
    });

    if (missingClasses.size > 0) {
      throw new ApiError(
        400,
        "CLASS_NOT_FOUND",
        `Referenced classes were not found: ${Array.from(missingClasses).join(", ")}`,
        { missingClasses: Array.from(missingClasses) }
      );
    }

    const hashedEntries = await Promise.all(
      resolvedRows.map(async (item) => {
        const temporaryPassword = generateTemporaryPassword(12);
        const passwordHash = await hashPassword(temporaryPassword);
        return {
          ...item,
          temporaryPassword,
          passwordHash,
        };
      })
    );

    const created = await prisma.$transaction(async (tx) => {
      const results: Array<{
        user: {
          id: string;
          schoolId: string;
          role: string;
          adminType: string | null;
          identifier: string;
          firstName: string;
          lastName: string;
          locale: string;
          mustChangePassword: boolean;
          isActive: boolean;
          createdAt: Date;
          updatedAt: Date;
        };
        temporaryPassword: string;
        className: string;
      }> = [];

      for (const entry of hashedEntries) {
        const user = await tx.user.create({
          data: {
            schoolId: session.schoolId,
            role: "STUDENT",
            adminType: null,
            identifier: entry.identifier,
            passwordHash: entry.passwordHash,
            firstName: entry.firstName,
            lastName: entry.lastName,
            locale: "fr",
            mustChangePassword: true,
            isActive: true,
          },
          select: USER_PUBLIC_SELECT,
        });

        await tx.studentEnrollment.create({
          data: {
            studentId: user.id,
            classId: entry.targetClass!.id,
            academicYear: entry.targetClass!.academicYear,
            isActive: true,
          },
        });

        results.push({
          user,
          temporaryPassword: entry.temporaryPassword,
          className: entry.targetClass!.name,
        });
      }

      return results;
    });

    return NextResponse.json({ created }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
