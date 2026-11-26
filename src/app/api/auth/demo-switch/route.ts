import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { organizations, users, type UserRole } from "@/db/schema";
import { createSession, type SessionUser } from "@/lib/auth";

const demoSwitchSchema = z.object({
  role: z.enum(["ADMIN", "MANAGER", "STAFF"]),
});

const DEMO_EMAILS: Record<UserRole, string> = {
  ADMIN: "admin@stockflow.dev",
  MANAGER: "manager@stockflow.dev",
  STAFF: "staff@stockflow.dev",
};

const DEMO_FALLBACK_USERS: Record<UserRole, SessionUser> = {
  ADMIN: {
    id: 1,
    name: "Budi Santoso",
    email: "admin@stockflow.dev",
    role: "ADMIN",
    organizationId: 1,
    organizationName: "Kopi Senopati Roastery",
    organizationPlan: "PRO",
  },
  MANAGER: {
    id: 2,
    name: "Siti Rahmawati",
    email: "manager@stockflow.dev",
    role: "MANAGER",
    organizationId: 1,
    organizationName: "Kopi Senopati Roastery",
    organizationPlan: "PRO",
  },
  STAFF: {
    id: 3,
    name: "Andi Pratama",
    email: "staff@stockflow.dev",
    role: "STAFF",
    organizationId: 1,
    organizationName: "Kopi Senopati Roastery",
    organizationPlan: "PRO",
  },
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = demoSwitchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Peran tidak valid. Harap pilih ADMIN, MANAGER, atau STAFF." },
        { status: 400 }
      );
    }

    const targetRole = parsed.data.role;
    const targetEmail = DEMO_EMAILS[targetRole];

    let sessionUser: SessionUser = DEMO_FALLBACK_USERS[targetRole];

    try {
      const [row] = await db
        .select({
          user: users,
          org: organizations,
        })
        .from(users)
        .innerJoin(organizations, eq(users.organizationId, organizations.id))
        .where(
          and(
            eq(users.email, targetEmail),
            eq(organizations.slug, "kopi-senopati")
          )
        )
        .limit(1);

      if (row) {
        sessionUser = {
          id: row.user.id,
          name: row.user.name,
          email: row.user.email,
          role: row.user.role,
          organizationId: row.org.id,
          organizationName: row.org.name,
          organizationPlan: row.org.plan,
        };
      }
    } catch (dbErr) {
      console.warn("Demo switch DB lookup fallback:", dbErr);
    }

    await createSession(sessionUser);

    return NextResponse.json({ user: sessionUser });
  } catch (error) {
    console.error("POST /api/auth/demo-switch error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan server" },
      { status: 500 }
    );
  }
}
