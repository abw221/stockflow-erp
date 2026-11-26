import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { salesOrders } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import {
  OrderServiceError,
  transitionSalesOrderStatus,
} from "@/lib/services/orders";

const patchSoSchema = z.object({
  status: z.enum(["PENDING", "FULFILLED", "CANCELLED"]),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    const soId = Number(id);
    if (!Number.isInteger(soId) || soId <= 0) {
      return NextResponse.json(
        { error: "Invalid sales order ID" },
        { status: 400 }
      );
    }

    const so = await db.query.salesOrders.findFirst({
      where: and(
        eq(salesOrders.id, soId),
        eq(salesOrders.organizationId, session.organizationId)
      ),
      with: {
        createdBy: {
          columns: { id: true, name: true, email: true, role: true },
        },
        items: {
          with: {
            product: true,
          },
        },
      },
    });

    if (!so) {
      return NextResponse.json(
        { error: "Sales order not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ salesOrder: so });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/sales-orders/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load sales order" },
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
    const soId = Number(id);
    if (!Number.isInteger(soId) || soId <= 0) {
      return NextResponse.json(
        { error: "Invalid sales order ID" },
        { status: 400 }
      );
    }

    const body = await request.json();
    const parsed = patchSoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid status value", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    await transitionSalesOrderStatus(soId, parsed.data.status, user);

    const updatedSo = await db.query.salesOrders.findFirst({
      where: eq(salesOrders.id, soId),
      with: {
        createdBy: {
          columns: { id: true, name: true, email: true, role: true },
        },
        items: {
          with: {
            product: true,
          },
        },
      },
    });

    return NextResponse.json({ salesOrder: updatedSo });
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
    console.error("PATCH /api/sales-orders/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update sales order" },
      { status: 500 }
    );
  }
}
