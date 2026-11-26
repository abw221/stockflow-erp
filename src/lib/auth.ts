import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import type { PlanTier, UserRole } from "@/db/schema";

export const SESSION_COOKIE_NAME = "stockflow_session";

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "stockflow-erp-dev-secret-change-in-production-32bytes"
);

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  organizationId: number;
  organizationName: string;
  organizationPlan: PlanTier;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Administrator",
  MANAGER: "Procurement Manager",
  STAFF: "Warehouse Staff",
};

export type Permission =
  | "inventory:read"
  | "inventory:write"
  | "inventory:adjust"
  | "suppliers:read"
  | "suppliers:write"
  | "po:read"
  | "po:create"
  | "po:approve"
  | "po:receive"
  | "so:read"
  | "so:create"
  | "so:fulfill"
  | "audit:read"
  | "users:manage";

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  ADMIN: [
    "inventory:read",
    "inventory:write",
    "inventory:adjust",
    "suppliers:read",
    "suppliers:write",
    "po:read",
    "po:create",
    "po:approve",
    "po:receive",
    "so:read",
    "so:create",
    "so:fulfill",
    "audit:read",
    "users:manage",
  ],
  MANAGER: [
    "inventory:read",
    "inventory:write",
    "inventory:adjust",
    "suppliers:read",
    "suppliers:write",
    "po:read",
    "po:create",
    "po:approve",
    "po:receive",
    "so:read",
    "so:create",
    "so:fulfill",
    "audit:read",
  ],
  STAFF: [
    "inventory:read",
    "inventory:adjust",
    "suppliers:read",
    "po:read",
    "po:create",
    "po:receive",
    "so:read",
    "so:create",
    "so:fulfill",
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: String(user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId,
    organizationName: user.organizationName,
    organizationPlan: user.organizationPlan,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(JWT_SECRET);
}

export async function verifySessionToken(
  token: string
): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    if (
      !payload.sub ||
      typeof payload.name !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string" ||
      typeof payload.organizationId !== "number" ||
      typeof payload.organizationName !== "string" ||
      typeof payload.organizationPlan !== "string"
    ) {
      return null;
    }
    return {
      id: Number(payload.sub),
      name: payload.name,
      email: payload.email,
      role: payload.role as UserRole,
      organizationId: payload.organizationId,
      organizationName: payload.organizationName,
      organizationPlan: payload.organizationPlan as PlanTier,
    };
  } catch {
    return null;
  }
}

export async function createSession(user: SessionUser): Promise<void> {
  const token = await signSessionToken(user);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
}

export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireAuth(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}

export async function requireRole(
  allowedRoles: UserRole[]
): Promise<SessionUser> {
  const session = await requireAuth();
  if (!allowedRoles.includes(session.role)) {
    throw new Error("FORBIDDEN");
  }
  return session;
}
