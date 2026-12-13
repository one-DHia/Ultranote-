import { ApiError } from "@/lib/auth/rbac";

export interface CsvStudentRow {
  rowNumber: number;
  firstName: string;
  lastName: string;
  className: string;
  customIdentifier?: string;
}

function detectDelimiter(headerLine: string): "," | ";" {
  let commaCount = 0;
  let semicolonCount = 0;
  let inQuotes = false;

  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i];
    if (ch === '"') {
      if (inQuotes && headerLine[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (ch === ",") commaCount++;
      if (ch === ";") semicolonCount++;
    }
  }

  return semicolonCount > commaCount ? ";" : ",";
}

function parseCsvLine(line: string, delimiter: "," | ";"): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }

  fields.push(current.trim());
  return fields;
}

function normalizeHeaderName(header: string): string {
  return header.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

export function parseStudentCsv(csvText: string): CsvStudentRow[] {
  const withoutBom = csvText.replace(/^\uFEFF/, "");
  const rawLines = withoutBom.split(/\r?\n/);

  const nonEmptyLines: Array<{ lineNumber: number; content: string }> = [];
  rawLines.forEach((line, index) => {
    if (line.trim().length > 0) {
      nonEmptyLines.push({ lineNumber: index + 1, content: line });
    }
  });

  if (nonEmptyLines.length === 0) {
    return [];
  }

  const headerEntry = nonEmptyLines[0];
  const delimiter = detectDelimiter(headerEntry.content);
  const rawHeaders = parseCsvLine(headerEntry.content, delimiter);
  const normalizedHeaders = rawHeaders.map(normalizeHeaderName);

  const firstNameIdx = normalizedHeaders.findIndex(
    (h) => h === "firstname" || h === "prenom"
  );
  const lastNameIdx = normalizedHeaders.findIndex(
    (h) => h === "lastname" || h === "nom"
  );
  const classNameIdx = normalizedHeaders.findIndex(
    (h) => h === "classname" || h === "classe" || h === "class"
  );
  const customIdentifierIdx = normalizedHeaders.findIndex(
    (h) =>
      h === "customidentifier" ||
      h === "identifier" ||
      h === "identifiant" ||
      h === "email"
  );

  if (firstNameIdx === -1 || lastNameIdx === -1 || classNameIdx === -1) {
    throw new ApiError(
      400,
      "INVALID_CSV_HEADERS",
      "CSV headers must include firstName, lastName, and className"
    );
  }

  const rows: CsvStudentRow[] = [];

  for (let i = 1; i < nonEmptyLines.length; i++) {
    const { lineNumber, content } = nonEmptyLines[i];
    const cells = parseCsvLine(content, delimiter);

    const firstName = (cells[firstNameIdx] ?? "").trim();
    const lastName = (cells[lastNameIdx] ?? "").trim();
    const className = (cells[classNameIdx] ?? "").trim();
    const customIdentifierRaw =
      customIdentifierIdx >= 0 ? (cells[customIdentifierIdx] ?? "").trim() : "";

    if (!firstName || !lastName || !className) {
      throw new ApiError(
        400,
        "INVALID_CSV_ROW",
        `Row ${lineNumber} is missing required fields (firstName, lastName, className)`,
        { rowNumber: lineNumber }
      );
    }

    rows.push({
      rowNumber: lineNumber,
      firstName,
      lastName,
      className,
      ...(customIdentifierRaw.length > 0
        ? { customIdentifier: customIdentifierRaw }
        : {}),
    });
  }

  return rows;
}
