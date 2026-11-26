import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { products, stockMovements, auditLogs } from "@/db/schema";
import { getSession } from "@/lib/auth";

const adjustStockSchema = z.object({
  quantityDelta: z.coerce
    .number()
    .int("Adjustment must be a whole number")
    .refine((val) => val !== 0, "Adjustment quantity cannot be zero"),
  reason: z.string().trim().min(3, "Please provide a reason for this adjustment").max(300),
  referenceId: z.string().trim().max(100).optional().nullable(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role !== "ADMIN" && session.role !== "MANAGER") {
      return NextResponse.json(
        { error: "Forbidden: Only Administrators and Managers can adjust stock" },
        { status: 403 }
      );
    }

    const { id } = await params;
    const productId = Number(id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const body = await request.json();
    const parsed = adjustStockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid adjustment request" },
        { status: 400 }
      );
    }

    const { quantityDelta, reason, referenceId } = parsed.data;

    const result = await db.transaction(async (tx) => {
      const [product] = await tx
        .select()
        .from(products)
        .where(
          and(
            eq(products.id, productId),
            eq(products.organizationId, session.organizationId)
          )
        )
        .limit(1);

      if (!product) {
        return { error: "Product not found", status: 404 as const };
      }

      const previousQty = product.stockQty;
      const newQty = previousQty + quantityDelta;

      if (newQty < 0) {
        return {
          error: `Insufficient stock. Current quantity is ${previousQty}, cannot adjust by ${quantityDelta}.`,
          status: 400 as const,
        };
      }

      const [updatedProduct] = await tx
        .update(products)
        .set({
          stockQty: newQty,
          updatedAt: new Date(),
        })
        .where(eq(products.id, productId))
        .returning();

      const [movement] = await tx
        .insert(stockMovements)
        .values({
          organizationId: session.organizationId,
          productId,
          type: "ADJUSTMENT",
          quantityDelta,
          previousQty,
          newQty,
          referenceId: referenceId ?? null,
          reason,
          performedById: session.id,
        })
        .returning();

      await tx.insert(auditLogs).values({
        organizationId: session.organizationId,
        userId: session.id,
        action: "ADJUST_STOCK",
        entityType: "PRODUCT",
        entityId: String(productId),
        details: {
          sku: product.sku,
          previousQty,
          newQty,
          delta: quantityDelta,
          reason,
        },
      });

      return { product: updatedProduct, movement, status: 200 as const };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      product: result.product,
      movement: result.movement,
    });
  } catch (error) {
    console.error("POST /api/inventory/[id]/adjust error:", error);
    return NextResponse.json(
      { error: "Failed to adjust stock" },
      { status: 500 }
    );
  }
}
