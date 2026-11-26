import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { auditLogs, organizations, users } from "@/db/schema";
import { hashPassword, requireAuth, requireRole } from "@/lib/auth";

const createMemberSchema = z.object({
  name: z.string().min(2, "Nama minimal 2 karakter"),
  email: z.string().email("Email tidak valid"),
  password: z.string().min(6, "Kata sandi minimal 6 karakter"),
  role: z.enum(["ADMIN", "MANAGER", "STAFF"]),
});

export async function GET() {
  try {
    const session = await requireAuth();

    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, session.organizationId))
      .limit(1);

    const members = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.organizationId, session.organizationId))
      .orderBy(asc(users.createdAt));

    return NextResponse.json({
      organization: org ?? {
        id: session.organizationId,
        name: session.organizationName,
        plan: session.organizationPlan,
      },
      members,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/team error:", error);
    return NextResponse.json(
      { error: "Gagal memuat data tim" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireRole(["ADMIN"]);
    const body = await request.json();
    const parsed = createMemberSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Data tidak valid" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { error: "Email sudah digunakan oleh pengguna lain" },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);

    const [member] = await db
      .insert(users)
      .values({
        organizationId: session.organizationId,
        name: parsed.data.name.trim(),
        email,
        passwordHash,
        role: parsed.data.role,
      })
      .returning({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        createdAt: users.createdAt,
      });

    await db.insert(auditLogs).values({
      organizationId: session.organizationId,
      userId: session.id,
      action: "ADD_TEAM_MEMBER",
      entityType: "USER",
      entityId: String(member.id),
      details: { email: member.email, role: member.role },
    });

    return NextResponse.json({ member }, { status: 201 });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "UNAUTHORIZED") {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
      if (error.message === "FORBIDDEN") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }
    console.error("POST /api/team error:", error);
    return NextResponse.json(
      { error: "Gagal menambahkan anggota tim" },
      { status: 500 }
    );
  }
}
