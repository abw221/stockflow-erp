import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { suppliers, auditLogs } from "@/db/schema";
import { getSession } from "@/lib/auth";

const createSupplierSchema = z.object({
  name: z.string().trim().min(1, "Supplier name is required").max(200),
  contactName: z.string().trim().min(1, "Contact name is required").max(150),
  email: z.string().trim().email("Valid email address is required"),
  phone: z.string().trim().max(50).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  leadTimeDays: z.coerce.number().int().min(1, "Lead time must be at least 1 day").default(7),
});

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rows = await db
      .select()
      .from(suppliers)
      .where(eq(suppliers.organizationId, session.organizationId))
      .orderBy(asc(suppliers.name));

    return NextResponse.json({ suppliers: rows });
  } catch (error) {
    console.error("GET /api/suppliers error:", error);
    return NextResponse.json(
      { error: "Failed to load suppliers" },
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
    const parsed = createSupplierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid supplier data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const [created] = await db
      .insert(suppliers)
      .values({
        organizationId: session.organizationId,
        name: data.name,
        contactName: data.contactName,
        email: data.email,
        phone: data.phone ?? null,
        address: data.address ?? null,
        leadTimeDays: data.leadTimeDays,
      })
      .returning();

    await db.insert(auditLogs).values({
      organizationId: session.organizationId,
      userId: session.id,
      action: "CREATE_SUPPLIER",
      entityType: "SUPPLIER",
      entityId: String(created.id),
      details: { name: created.name, leadTimeDays: created.leadTimeDays },
    });

    return NextResponse.json({ supplier: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/suppliers error:", error);
    return NextResponse.json(
      { error: "Failed to create supplier" },
      { status: 500 }
    );
  }
}
