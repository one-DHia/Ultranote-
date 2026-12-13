import type { z } from "zod";
import { ApiError } from "@/lib/auth/rbac";

const FORBIDDEN_UPLOAD_KEYS = new Set([
  "file",
  "files",
  "attachment",
  "attachments",
  "document",
  "documents",
]);

export function assertNoBinaryContentType(req: Request): void {
  const contentType = (req.headers.get("content-type") ?? "").toLowerCase();
  if (
    contentType.includes("multipart/form-data") ||
    contentType.includes("application/octet-stream")
  ) {
    throw new ApiError(
      415,
      "UPLOADS_DISABLED_V1",
      "Document and file uploads are not supported in V1"
    );
  }
}

function findForbiddenUploadKey(value: unknown): string | null {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findForbiddenUploadKey(item);
      if (found) return found;
    }
    return null;
  }

  if (value !== null && typeof value === "object") {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_UPLOAD_KEYS.has(key.toLowerCase())) {
        return key;
      }
      const found = findForbiddenUploadKey(nested);
      if (found) return found;
    }
  }

  return null;
}

export async function parseJsonBodyNoUploads<T>(
  req: Request,
  schema: z.ZodType<T>
): Promise<T> {
  assertNoBinaryContentType(req);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Malformed JSON request body");
  }

  const forbiddenField = findForbiddenUploadKey(raw);
  if (forbiddenField) {
    throw new ApiError(
      400,
      "UPLOADS_DISABLED_V1",
      "Document and file uploads are not supported in V1",
      { field: forbiddenField }
    );
  }

  return schema.parse(raw);
}
