import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { purchaseOrders } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import {
  OrderServiceError,
  transitionPurchaseOrderStatus,
} from "@/lib/services/orders";

const patchPoSchema = z.object({
  status: z.enum([
    "DRAFT",
    "PENDING_APPROVAL",
    "APPROVED",
    "RECEIVED",
    "CANCELLED",
  ]),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    const poId = Number(id);
    if (!Number.isInteger(poId) || poId <= 0) {
      return NextResponse.json(
        { error: "Invalid purchase order ID" },
        { status: 400 }
      );
    }

    const po = await db.query.purchaseOrders.findFirst({
      where: and(
        eq(purchaseOrders.id, poId),
        eq(purchaseOrders.organizationId, session.organizationId)
      ),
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

    if (!po) {
      return NextResponse.json(
        { error: "Purchase order not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ purchaseOrder: po });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/purchase-orders/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load purchase order" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const poId = Number(id);
    if (!Number.isInteger(poId) || poId <= 0) {
      return NextResponse.json(
        { error: "Invalid purchase order ID" },
        { status: 400 }
      );
    }

    const body = await request.json();
    const parsed = patchPoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid status value", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    await transitionPurchaseOrderStatus(poId, parsed.data.status, user);

    const updatedPo = await db.query.purchaseOrders.findFirst({
      where: eq(purchaseOrders.id, poId),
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

    return NextResponse.json({ purchaseOrder: updatedPo });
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
    console.error("PATCH /api/purchase-orders/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update purchase order" },
      { status: 500 }
    );
  }
}
