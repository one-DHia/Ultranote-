import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getLocaleDirection, LOCALES } from "@/i18n/request";

const ROOT_DIR = path.resolve(__dirname, "../..");
const SRC_DIR = path.join(ROOT_DIR, "src");
const MESSAGES_DIR = path.join(ROOT_DIR, "messages");

const FORBIDDEN_CDN_HOSTS = [
  "cdn.tailwindcss.com",
  "fonts.googleapis.com",
];

// Matches physical directional Tailwind utility classes while ignoring logical
// counterparts (ms-, me-, ps-, pe-, start-, end-, text-start, text-end, border-s, border-e)
// and unrelated hyphenated identifiers (e.g. html-lang, top-left-radius).
const FORBIDDEN_TAILWIND_CLASS_RE =
  /(?:^|[\s"'`:!])(?:-?(?:ml|mr|left|right)-[a-zA-Z0-9_[\]./%-]+|(?:pl|pr)-[a-zA-Z0-9_[\]./%-]+|text-(?:left|right)(?=$|[\s"'`:;})])|border-[lr](?:-[a-zA-Z0-9_[\]./%-]+)?(?=$|[\s"'`:;})]))/g;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function flattenMessages(
  obj: unknown,
  prefix = "",
  out: Record<string, unknown> = {}
): Record<string, unknown> {
  if (!isPlainObject(obj)) {
    throw new Error(`Expected plain object at key "${prefix || "<root>"}"`);
  }

  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (isPlainObject(value)) {
      const nestedKeys = Object.keys(value);
      expect(
        nestedKeys.length,
        `Nested translation group "${fullKey}" must not be empty`
      ).toBeGreaterThan(0);
      flattenMessages(value, fullKey, out);
    } else {
      out[fullKey] = value;
    }
  }

  return out;
}

function walkFiles(dir: string, extensions?: Set<string>): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath, extensions));
    } else if (entry.isFile()) {
      if (!extensions || extensions.has(path.extname(entry.name))) {
        results.push(fullPath);
      }
    }
  }

  return results;
}

function findDirectoriesMatching(
  dir: string,
  pattern: RegExp,
  skipDirs: Set<string>
): string[] {
  if (!fs.existsSync(dir)) return [];
  const matches: string[] = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (skipDirs.has(entry.name)) continue;

    const fullPath = path.join(dir, entry.name);
    if (pattern.test(entry.name)) {
      matches.push(path.relative(ROOT_DIR, fullPath));
    }
    matches.push(...findDirectoriesMatching(fullPath, pattern, skipDirs));
  }

  return matches;
}

function stripCommentsForCssScan(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, " "))
    .replace(/^\s*\/\/.*$/gm, "");
}

describe("i18n & locale direction", () => {
  it("exposes supported locales fr, ar, en", () => {
    expect([...LOCALES].sort()).toEqual(["ar", "en", "fr"]);
  });

  it("returns rtl for ar and ltr for fr and en", () => {
    expect(getLocaleDirection("ar")).toBe("rtl");
    expect(getLocaleDirection("fr")).toBe("ltr");
    expect(getLocaleDirection("en")).toBe("ltr");
  });
});

describe("translation message parity (fr / ar / en)", () => {
  const localeFiles = ["fr", "ar", "en"] as const;

  function loadFlattenedByLocale(): Record<string, Record<string, unknown>> {
    const flattenedByLocale: Record<string, Record<string, unknown>> = {};
    for (const locale of localeFiles) {
      const filePath = path.join(MESSAGES_DIR, `${locale}.json`);
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed: unknown = JSON.parse(raw);
      flattenedByLocale[locale] = flattenMessages(parsed);
    }
    return flattenedByLocale;
  }

  it("has non-empty string leaf values for every key in fr, ar, and en", () => {
    const flattenedByLocale = loadFlattenedByLocale();
    for (const locale of localeFiles) {
      const entries = Object.entries(flattenedByLocale[locale]);
      expect(entries.length).toBeGreaterThan(0);

      const invalidKeys = entries
        .filter(([, val]) => typeof val !== "string" || val.trim().length === 0)
        .map(([key]) => key);

      expect(
        invalidKeys,
        `Locale "${locale}" has non-string or empty translation values`
      ).toEqual([]);
    }
  });

  it("maintains strict recursive key parity across fr.json, ar.json, and en.json", () => {
    const flattenedByLocale = loadFlattenedByLocale();
    const frKeys = Object.keys(flattenedByLocale.fr).sort();
    const arKeys = Object.keys(flattenedByLocale.ar).sort();
    const enKeys = Object.keys(flattenedByLocale.en).sort();

    const frSet = new Set(frKeys);
    const arSet = new Set(arKeys);
    const enSet = new Set(enKeys);

    expect(
      arKeys.filter((k) => !frSet.has(k)),
      "Extra keys in ar.json missing from fr.json"
    ).toEqual([]);
    expect(
      frKeys.filter((k) => !arSet.has(k)),
      "Keys in fr.json missing from ar.json"
    ).toEqual([]);

    expect(
      enKeys.filter((k) => !frSet.has(k)),
      "Extra keys in en.json missing from fr.json"
    ).toEqual([]);
    expect(
      frKeys.filter((k) => !enSet.has(k)),
      "Keys in fr.json missing from en.json"
    ).toEqual([]);

    expect(arKeys).toEqual(frKeys);
    expect(enKeys).toEqual(frKeys);
  });
});

describe("strict logical CSS enforcement across src/", () => {
  it("contains zero physical directional Tailwind classes in .ts/.tsx/.css files", () => {
    expect(fs.existsSync(SRC_DIR)).toBe(true);
    const files = walkFiles(SRC_DIR, new Set([".ts", ".tsx", ".css"]));
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];

    for (const filePath of files) {
      const raw = fs.readFileSync(filePath, "utf8");
      const cleaned = stripCommentsForCssScan(raw);
      const lines = cleaned.split(/\r?\n/);

      lines.forEach((line, idx) => {
        FORBIDDEN_TAILWIND_CLASS_RE.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = FORBIDDEN_TAILWIND_CLASS_RE.exec(line)) !== null) {
          const relPath = path.relative(ROOT_DIR, filePath);
          violations.push(`${relPath}:${idx + 1}: ${match[0].trim()}`);
        }
      });
    }

    expect(
      violations,
      "Physical directional Tailwind classes are forbidden; use logical ms-/me-/ps-/pe-/start-/end-/text-start/text-end/border-s/border-e"
    ).toEqual([]);
  });
});

describe("Law 18-07 sovereignty & Stitch exclusion checks", () => {
  it("does not include any Stitch prototype folder in the repository", () => {
    const stitchDirs = findDirectoriesMatching(
      ROOT_DIR,
      /stitch/i,
      new Set([".git", "node_modules", ".next", "backups"])
    );

    expect(
      stitchDirs,
      "Stitch prototype folder must never be copied or committed into the repository"
    ).toEqual([]);
  });

  it("contains zero external CDN URLs (cdn.tailwindcss.com, fonts.googleapis.com) in src/", () => {
    expect(fs.existsSync(SRC_DIR)).toBe(true);
    const files = walkFiles(SRC_DIR);
    expect(files.length).toBeGreaterThan(0);

    const cdnViolations: string[] = [];

    for (const filePath of files) {
      const content = fs.readFileSync(filePath, "utf8");
      for (const host of FORBIDDEN_CDN_HOSTS) {
        if (content.includes(host)) {
          cdnViolations.push(`${path.relative(ROOT_DIR, filePath)} -> ${host}`);
        }
      }
    }

    expect(
      cdnViolations,
      "External CDN hosts are forbidden in src/; bundle fonts and Tailwind locally"
    ).toEqual([]);
  });
});
