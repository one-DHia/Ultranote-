import { NextResponse } from "next/server";
import { assertNoOptionalJsonUploads } from "@/lib/api/guards";
import { jsonError } from "@/lib/auth/rbac";
import { clearSessionCookie } from "@/lib/auth/session";

export async function POST(req: Request) {
  try {
    await assertNoOptionalJsonUploads(req);
    const response = NextResponse.json({ ok: true }, { status: 200 });
    clearSessionCookie(response, req);
    return response;
  } catch (err) {
    return jsonError(err);
  }
}
