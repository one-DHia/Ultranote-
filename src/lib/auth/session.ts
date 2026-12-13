import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { AdminType, Role } from "@prisma/client";
import { LOCALES, type Locale } from "@/i18n/request";

export const SESSION_COOKIE_NAME = "ultranote_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const DEV_TEST_FALLBACK_SECRET = "ultranote-dev-test-jwt-secret-min-32-chars";

export interface SessionUser {
  id: string;
  schoolId: string;
  role: Role;
  adminType: AdminType | null;
  identifier: string;
  firstName: string;
  lastName: string;
  locale: Locale;
  mustChangePassword: boolean;
}

function getJwtSecretKey(): Uint8Array {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret && envSecret.length > 0) {
    return new TextEncoder().encode(envSecret);
  }
  if (process.env.NODE_ENV !== "production") {
    return new TextEncoder().encode(DEV_TEST_FALLBACK_SECRET);
  }
  throw new Error("JWT_SECRET environment variable must be configured in production");
}

function isValidRole(value: unknown): value is Role {
  return (
    value === "STUDENT" ||
    value === "PARENT" ||
    value === "TEACHER" ||
    value === "ADMIN"
  );
}

function isValidAdminType(value: unknown): value is AdminType {
  return value === "DIRECTION" || value === "VIE_SCOLAIRE";
}

export function normalizeLocale(value: unknown): Locale {
  if (typeof value === "string" && (LOCALES as readonly string[]).includes(value)) {
    return value as Locale;
  }
  return "fr";
}

export async function createSession(user: SessionUser): Promise<string> {
  const secretKey = getJwtSecretKey();
  return new SignJWT({
    schoolId: user.schoolId,
    role: user.role,
    adminType: user.adminType,
    identifier: user.identifier,
    firstName: user.firstName,
    lastName: user.lastName,
    locale: user.locale,
    mustChangePassword: user.mustChangePassword,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey);
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  if (!token || typeof token !== "string") return null;
  try {
    const secretKey = getJwtSecretKey();
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ["HS256"],
    });

    if (
      typeof payload.sub !== "string" ||
      typeof payload.schoolId !== "string" ||
      !isValidRole(payload.role) ||
      typeof payload.identifier !== "string" ||
      typeof payload.firstName !== "string" ||
      typeof payload.lastName !== "string"
    ) {
      return null;
    }

    const adminType =
      payload.adminType === null || payload.adminType === undefined
        ? null
        : isValidAdminType(payload.adminType)
          ? payload.adminType
          : null;

    return {
      id: payload.sub,
      schoolId: payload.schoolId,
      role: payload.role,
      adminType,
      identifier: payload.identifier,
      firstName: payload.firstName,
      lastName: payload.lastName,
      locale: normalizeLocale(payload.locale),
      mustChangePassword: Boolean(payload.mustChangePassword),
    };
  } catch {
    return null;
  }
}

export function extractCookieFromHeader(
  cookieHeader: string | null,
  cookieName: string
): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const name = trimmed.slice(0, eqIndex).trim();
    if (name === cookieName) {
      const rawValue = trimmed.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return null;
}

export async function getSession(req?: Request): Promise<SessionUser | null> {
  let token: string | null = null;
  if (req) {
    token = extractCookieFromHeader(req.headers.get("cookie"), SESSION_COOKIE_NAME);
  } else {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
  }
  if (!token) return null;
  return verifySessionToken(token);
}

function shouldUseSecureCookie(req?: Request): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  if (process.env.NODE_ENV !== "production") return false;
  if (!req) return false;
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim() === "https";
  }
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function attachSessionCookie(
  res: NextResponse,
  token: string,
  req?: Request
): void {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    secure: shouldUseSecureCookie(req),
  });
}

export function clearSessionCookie(res: NextResponse, req?: Request): void {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: shouldUseSecureCookie(req),
  });
}
