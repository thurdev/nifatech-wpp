import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import type { H3Event } from "h3";

export const SESSION_COOKIE = "nifa_session";
const SESSION_TTL = "30d";

export interface DbUser {
  id: string;
  phone: string;
  password_hash: string;
  name: string | null;
  is_admin: boolean;
  account_type: "regular" | "reseller";
  reseller_approved: boolean;
  created_at: string;
}

/** Public-safe view of a user (no password hash) plus the effective type. */
export interface SafeUser {
  id: string;
  phone: string;
  name: string | null;
  isAdmin: boolean;
  accountType: "regular" | "reseller";
  resellerApproved: boolean;
  /** What the inventory logic actually uses: reseller only once approved. */
  effectiveType: "regular" | "reseller";
}

export function toSafeUser(u: DbUser): SafeUser {
  const effectiveType =
    u.account_type === "reseller" && u.reseller_approved ? "reseller" : "regular";
  return {
    id: u.id,
    phone: u.phone,
    name: u.name,
    isAdmin: u.is_admin,
    accountType: u.account_type,
    resellerApproved: u.reseller_approved,
    effectiveType,
  };
}

// --- passwords ---------------------------------------------------------------

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// --- session (JWT in httpOnly cookie) ---------------------------------------

function secret(): Uint8Array {
  const s = useRuntimeConfig().authSecret as string;
  if (!s) {
    throw createError({
      statusCode: 500,
      statusMessage: "AUTH_SECRET não configurado.",
    });
  }
  return new TextEncoder().encode(s);
}

export async function issueSession(event: H3Event, user: DbUser): Promise<void> {
  const token = await new SignJWT({ phone: user.phone, isAdmin: user.is_admin })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(SESSION_TTL)
    .sign(secret());

  setCookie(event, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: !import.meta.dev,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function clearAuthSession(event: H3Event): void {
  deleteCookie(event, SESSION_COOKIE, { path: "/" });
}

/** Returns the current user (fresh from DB) or null. */
export async function getUserFromEvent(event: H3Event): Promise<SafeUser | null> {
  const token = getCookie(event, SESSION_COOKIE);
  if (!token) return null;

  let sub: string;
  try {
    const { payload } = await jwtVerify(token, secret());
    sub = payload.sub as string;
  } catch {
    return null;
  }
  if (!sub) return null;

  const { data, error } = await useSupabase()
    .from("users")
    .select("*")
    .eq("id", sub)
    .maybeSingle();

  if (error || !data) return null;
  return toSafeUser(data as DbUser);
}

/** Throws 401 if not logged in. */
export async function requireUser(event: H3Event): Promise<SafeUser> {
  const user = await getUserFromEvent(event);
  if (!user) {
    throw createError({ statusCode: 401, statusMessage: "Não autenticado." });
  }
  return user;
}

/** Throws 401/403 if not an admin. */
export async function requireAdmin(event: H3Event): Promise<SafeUser> {
  const user = await requireUser(event);
  if (!user.isAdmin) {
    throw createError({ statusCode: 403, statusMessage: "Acesso negado." });
  }
  return user;
}

/** Normalise a Brazilian phone to digits only (drops +55/formatting). */
export function normalizePhone(input: string): string {
  return String(input || "").replace(/\D/g, "");
}
