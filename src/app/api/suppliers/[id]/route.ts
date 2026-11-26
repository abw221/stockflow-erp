import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { suppliers, auditLogs } from "@/db/schema";
import { getSession } from "@/lib/auth";

const updateSupplierSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  contactName: z.string().trim().min(1).max(150).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().max(50).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  leadTimeDays: z.coerce.number().int().min(1).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role !== "ADMIN" && session.role !== "MANAGER") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const supplierId = Number(id);
    if (!Number.isInteger(supplierId) || supplierId <= 0) {
      return NextResponse.json({ error: "Invalid supplier ID" }, { status: 400 });
    }

    const body = await request.json();
    const parsed = updateSupplierSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid supplier data" },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(suppliers)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(suppliers.id, supplierId),
          eq(suppliers.organizationId, session.organizationId)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }

    await db.insert(auditLogs).values({
      organizationId: session.organizationId,
      userId: session.id,
      action: "UPDATE_SUPPLIER",
      entityType: "SUPPLIER",
      entityId: String(updated.id),
      details: { name: updated.name },
    });

    return NextResponse.json({ supplier: updated });
  } catch (error) {
    console.error("PATCH /api/suppliers/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update supplier" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role !== "ADMIN" && session.role !== "MANAGER") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const supplierId = Number(id);
    if (!Number.isInteger(supplierId) || supplierId <= 0) {
      return NextResponse.json({ error: "Invalid supplier ID" }, { status: 400 });
    }

    const [deleted] = await db
      .delete(suppliers)
      .where(
        and(
          eq(suppliers.id, supplierId),
          eq(suppliers.organizationId, session.organizationId)
        )
      )
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }

    await db.insert(auditLogs).values({
      organizationId: session.organizationId,
      userId: session.id,
      action: "DELETE_SUPPLIER",
      entityType: "SUPPLIER",
      entityId: String(deleted.id),
      details: { name: deleted.name },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/suppliers/[id] error:", error);
    return NextResponse.json(
      { error: "Cannot delete supplier with linked purchase orders" },
      { status: 409 }
    );
  }
}
