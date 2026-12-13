import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const BCRYPT_COST = 10;

// Unambiguous alphanumeric characters (excludes 0/O, 1/I/l)
const PASSWORD_CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  if (!plain || !hash) return false;
  return bcrypt.compare(plain, hash);
}

export function generateTemporaryPassword(length = 12): string {
  const safeLength = Math.max(10, length);
  const bytes = crypto.randomBytes(safeLength);
  let result = "";
  for (let i = 0; i < safeLength; i++) {
    result += PASSWORD_CHARSET[bytes[i] % PASSWORD_CHARSET.length];
  }
  return result;
}
