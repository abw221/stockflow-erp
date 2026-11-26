import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  products,
  categories,
  stockMovements,
  users,
  auditLogs,
} from "@/db/schema";
import { getSession } from "@/lib/auth";

const updateProductSchema = z.object({
  sku: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  categoryId: z.coerce.number().int().positive().optional(),
  reorderPoint: z.coerce.number().int().min(0).optional(),
  unitCost: z.coerce.number().min(0).optional(),
  unitPrice: z.coerce.number().min(0).optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const productId = Number(id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const [product] = await db
      .select({
        id: products.id,
        sku: products.sku,
        name: products.name,
        description: products.description,
        categoryId: products.categoryId,
        categoryName: categories.name,
        stockQty: products.stockQty,
        reorderPoint: products.reorderPoint,
        unitCost: products.unitCost,
        unitPrice: products.unitPrice,
        createdAt: products.createdAt,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(
        and(
          eq(products.id, productId),
          eq(products.organizationId, session.organizationId)
        )
      )
      .limit(1);

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const movements = await db
      .select({
        id: stockMovements.id,
        type: stockMovements.type,
        quantityDelta: stockMovements.quantityDelta,
        previousQty: stockMovements.previousQty,
        newQty: stockMovements.newQty,
        referenceId: stockMovements.referenceId,
        reason: stockMovements.reason,
        performedByName: users.name,
        createdAt: stockMovements.createdAt,
      })
      .from(stockMovements)
      .leftJoin(users, eq(stockMovements.performedById, users.id))
      .where(eq(stockMovements.productId, productId))
      .orderBy(desc(stockMovements.createdAt))
      .limit(50);

    return NextResponse.json({ product, movements });
  } catch (error) {
    console.error("GET /api/inventory/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to load product details" },
      { status: 500 }
    );
  }
}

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
    const productId = Number(id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const body = await request.json();
    const parsed = updateProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid product update" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const updateValues: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (data.sku !== undefined) updateValues.sku = data.sku.toUpperCase();
    if (data.name !== undefined) updateValues.name = data.name;
    if (data.description !== undefined) updateValues.description = data.description;
    if (data.categoryId !== undefined) updateValues.categoryId = data.categoryId;
    if (data.reorderPoint !== undefined) updateValues.reorderPoint = data.reorderPoint;
    if (data.unitCost !== undefined) updateValues.unitCost = data.unitCost.toFixed(2);
    if (data.unitPrice !== undefined) updateValues.unitPrice = data.unitPrice.toFixed(2);

    const [updated] = await db
      .update(products)
      .set(updateValues)
      .where(
        and(
          eq(products.id, productId),
          eq(products.organizationId, session.organizationId)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await db.insert(auditLogs).values({
      organizationId: session.organizationId,
      userId: session.id,
      action: "UPDATE_PRODUCT",
      entityType: "PRODUCT",
      entityId: String(updated.id),
      details: { sku: updated.sku, name: updated.name },
    });

    return NextResponse.json({ product: updated });
  } catch (error) {
    console.error("PATCH /api/inventory/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update product" },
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
    if (session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only administrators can delete products" },
        { status: 403 }
      );
    }

    const { id } = await params;
    const productId = Number(id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const [deleted] = await db
      .delete(products)
      .where(
        and(
          eq(products.id, productId),
          eq(products.organizationId, session.organizationId)
        )
      )
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await db.insert(auditLogs).values({
      organizationId: session.organizationId,
      userId: session.id,
      action: "DELETE_PRODUCT",
      entityType: "PRODUCT",
      entityId: String(deleted.id),
      details: { sku: deleted.sku, name: deleted.name },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/inventory/[id] error:", error);
    return NextResponse.json(
      { error: "Cannot delete product referenced by existing orders" },
      { status: 409 }
    );
  }
}
