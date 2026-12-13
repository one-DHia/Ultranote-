import type { Role } from "@prisma/client";
import { ApiError } from "@/lib/auth/rbac";

export const ROLE_IDENTIFIER_SUFFIX: Record<Role, "stu" | "par" | "prof" | "adm"> = {
  STUDENT: "stu",
  PARENT: "par",
  TEACHER: "prof",
  ADMIN: "adm",
};

const CUSTOM_IDENTIFIER_RE =
  /^[a-z0-9]+(\.[a-z0-9]+)*\.(stu|par|prof|adm)@ultranote\.com$/;

export function normalizeNamePart(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function generateIdentifier(
  firstName: string,
  lastName: string,
  role: Role
): string {
  const first = normalizeNamePart(firstName);
  const last = normalizeNamePart(lastName);

  if (!first || !last) {
    throw new ApiError(
      400,
      "INVALID_IDENTIFIER_PARTS",
      "First name and last name must contain alphanumeric characters to generate an identifier"
    );
  }

  const suffix = ROLE_IDENTIFIER_SUFFIX[role];
  return `${first}.${last}.${suffix}@ultranote.com`;
}

export function normalizeCustomIdentifier(identifier: string): string {
  return identifier.trim().toLowerCase();
}

export function validateCustomIdentifier(identifier: string, role: Role): boolean {
  const normalized = normalizeCustomIdentifier(identifier);
  const match = CUSTOM_IDENTIFIER_RE.exec(normalized);
  if (!match) return false;
  const suffix = match[2];
  return suffix === ROLE_IDENTIFIER_SUFFIX[role];
}
