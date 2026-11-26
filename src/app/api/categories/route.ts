import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { categories, auditLogs } from "@/db/schema";
import { getSession } from "@/lib/auth";

const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required").max(100),
  description: z.string().trim().max(500).optional().nullable(),
});

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rows = await db
      .select()
      .from(categories)
      .where(eq(categories.organizationId, session.organizationId))
      .orderBy(asc(categories.name));

    return NextResponse.json({ categories: rows });
  } catch (error) {
    console.error("GET /api/categories error:", error);
    return NextResponse.json(
      { error: "Failed to load categories" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role !== "ADMIN" && session.role !== "MANAGER") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid category data" },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(categories)
      .values({
        organizationId: session.organizationId,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
      })
      .returning();

    await db.insert(auditLogs).values({
      organizationId: session.organizationId,
      userId: session.id,
      action: "CREATE_CATEGORY",
      entityType: "CATEGORY",
      entityId: String(created.id),
      details: { name: created.name },
    });

    return NextResponse.json({ category: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/categories error:", error);
    return NextResponse.json(
      { error: "Failed to create category (name may already exist)" },
      { status: 500 }
    );
  }
}
