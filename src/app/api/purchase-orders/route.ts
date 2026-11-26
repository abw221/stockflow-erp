import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { purchaseOrders, type PurchaseOrderStatus } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import {
  createPurchaseOrder,
  OrderServiceError,
} from "@/lib/services/orders";

const createPoSchema = z.object({
  supplierId: z.coerce.number().int().positive(),
  expectedDate: z.string().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive(),
        unitCost: z.coerce.number().min(0),
      })
    )
    .min(1, "At least one line item is required"),
});

const VALID_PO_STATUSES = new Set<PurchaseOrderStatus>([
  "DRAFT",
  "PENDING_APPROVAL",
  "APPROVED",
  "RECEIVED",
  "CANCELLED",
]);

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const statusParam = request.nextUrl.searchParams.get("status");

    const whereClause =
      statusParam && VALID_PO_STATUSES.has(statusParam as PurchaseOrderStatus)
        ? and(
            eq(purchaseOrders.organizationId, user.organizationId),
            eq(purchaseOrders.status, statusParam as PurchaseOrderStatus)
          )
        : eq(purchaseOrders.organizationId, user.organizationId);

    const list = await db.query.purchaseOrders.findMany({
      where: whereClause,
      orderBy: [desc(purchaseOrders.createdAt)],
      with: {
        supplier: true,
        createdBy: {
          columns: { id: true, name: true, email: true, role: true },
        },
        approvedBy: {
          columns: { id: true, name: true, email: true, role: true },
        },
        items: {
          with: {
            product: true,
          },
        },
      },
    });

    return NextResponse.json({ purchaseOrders: list, user });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/purchase-orders error:", err);
    return NextResponse.json(
      { error: "Failed to load purchase orders" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = createPoSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const created = await createPurchaseOrder(parsed.data, user);

    const fullPo = await db.query.purchaseOrders.findFirst({
      where: eq(purchaseOrders.id, created.id),
      with: {
        supplier: true,
        createdBy: {
          columns: { id: true, name: true, email: true, role: true },
        },
        approvedBy: {
          columns: { id: true, name: true, email: true, role: true },
        },
        items: {
          with: {
            product: true,
          },
        },
      },
    });

    return NextResponse.json({ purchaseOrder: fullPo }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (err instanceof OrderServiceError) {
      return NextResponse.json(
        { error: err.message, details: err.details },
        { status: err.statusCode }
      );
    }
    console.error("POST /api/purchase-orders error:", err);
    return NextResponse.json(
      { error: "Failed to create purchase order" },
      { status: 500 }
    );
  }
}
