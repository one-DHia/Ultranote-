import { describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import {
  generateIdentifier,
  normalizeNamePart,
  validateCustomIdentifier,
} from "@/lib/accounts/identifier";

function acceptsCustomIdentifier(identifier: string, role: Role): boolean {
  try {
    const result: unknown = validateCustomIdentifier(identifier, role);
    if (typeof result === "boolean") {
      return result;
    }
    if (typeof result === "string") {
      return result.length > 0;
    }
    if (typeof result === "object" && result !== null && "valid" in result) {
      return Boolean((result as { valid: unknown }).valid);
    }
    return true;
  } catch {
    return false;
  }
}

describe("normalizeNamePart", () => {
  it("lowercases, strips diacritics, and removes whitespace and punctuation", () => {
    expect(normalizeNamePart("Mohamed")).toBe("mohamed");
    expect(normalizeNamePart("Ben Ali")).toBe("benali");
    expect(normalizeNamePart("Mohaméd")).toBe("mohamed");
    expect(normalizeNamePart("Bèn   Ali")).toBe("benali");
    expect(normalizeNamePart("  El-Kader  O'Connor ")).toBe("elkaderoconnor");
  });
});

describe("generateIdentifier", () => {
  it("generates role-specific @ultranote.com identifiers for all four roles", () => {
    expect(generateIdentifier("Mohamed", "Ben Ali", "STUDENT")).toBe(
      "mohamed.benali.stu@ultranote.com"
    );
    expect(generateIdentifier("Mohaméd", "Bèn   Ali", "STUDENT")).toBe(
      "mohamed.benali.stu@ultranote.com"
    );
    expect(generateIdentifier("Amina", "Khelifi", "PARENT")).toBe(
      "amina.khelifi.par@ultranote.com"
    );
    expect(generateIdentifier("Karim", "Mansouri", "TEACHER")).toBe(
      "karim.mansouri.prof@ultranote.com"
    );
    expect(generateIdentifier("Nadia", "Boudiaf", "ADMIN")).toBe(
      "nadia.boudiaf.adm@ultranote.com"
    );
  });

  it("rejects empty or non-alphanumeric name parts", () => {
    expect(() => generateIdentifier("", "Ben Ali", "STUDENT")).toThrow();
    expect(() => generateIdentifier("Mohamed", "", "STUDENT")).toThrow();
    expect(() => generateIdentifier("   ", "Ben Ali", "TEACHER")).toThrow();
    expect(() => generateIdentifier("Mohamed", "--- !!!", "PARENT")).toThrow();
  });
});

describe("validateCustomIdentifier", () => {
  it.each<[string, Role]>([
    ["mohamed.benali.a.stu@ultranote.com", "STUDENT"],
    ["mohamed.benali.2.stu@ultranote.com", "STUDENT"],
    ["amina.khelifi.2.par@ultranote.com", "PARENT"],
    ["karim.mansouri.dept.prof@ultranote.com", "TEACHER"],
    ["nadia.boudiaf.dir.adm@ultranote.com", "ADMIN"],
  ])("accepts valid custom identifier %s for role %s", (identifier, role) => {
    expect(acceptsCustomIdentifier(identifier, role)).toBe(true);
  });

  it.each<[string, Role, string]>([
    ["mohamed.benali.prof@ultranote.com", "STUDENT", "mismatched suffix .prof for STUDENT"],
    ["amina.khelifi.stu@ultranote.com", "PARENT", "mismatched suffix .stu for PARENT"],
    ["karim.mansouri.adm@ultranote.com", "TEACHER", "mismatched suffix .adm for TEACHER"],
    ["nadia.boudiaf.par@ultranote.com", "ADMIN", "mismatched suffix .par for ADMIN"],
    ["mohamed.benali.stu@gmail.com", "STUDENT", "external domain"],
    ["mohamed.benali@ultranote.com", "STUDENT", "missing role suffix"],
    ["mohamed..benali.stu@ultranote.com", "STUDENT", "consecutive dots"],
    ["mohamed benali.stu@ultranote.com", "STUDENT", "contains whitespace"],
    ["", "STUDENT", "empty string"],
  ])("rejects invalid custom identifier %s for role %s (%s)", (identifier, role) => {
    expect(acceptsCustomIdentifier(identifier, role)).toBe(false);
  });
});
