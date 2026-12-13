import { NextResponse } from "next/server";
import { jsonError, requireSession } from "@/lib/auth/rbac";

export async function GET(req: Request) {
  try {
    const user = await requireSession(req);
    return NextResponse.json({ user }, { status: 200 });
  } catch (err) {
    return jsonError(err);
  }
}
