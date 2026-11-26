import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { salesOrders, type SalesOrderStatus } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { createSalesOrder, OrderServiceError } from "@/lib/services/orders";

const createSoSchema = z.object({
  customerName: z.string().trim().min(1, "Customer name is required").max(200),
  customerEmail: z
    .string()
    .trim()
    .email("Invalid email address")
    .or(z.literal(""))
    .nullable()
    .optional(),
  notes: z.string().max(1000).nullable().optional(),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().int().positive(),
        unitPrice: z.coerce.number().min(0),
      })
    )
    .min(1, "At least one line item is required"),
});

const VALID_SO_STATUSES = new Set<SalesOrderStatus>([
  "PENDING",
  "FULFILLED",
  "CANCELLED",
]);

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const statusParam = request.nextUrl.searchParams.get("status");

    const whereClause =
      statusParam && VALID_SO_STATUSES.has(statusParam as SalesOrderStatus)
        ? and(
            eq(salesOrders.organizationId, user.organizationId),
            eq(salesOrders.status, statusParam as SalesOrderStatus)
          )
        : eq(salesOrders.organizationId, user.organizationId);

    const list = await db.query.salesOrders.findMany({
      where: whereClause,
      orderBy: [desc(salesOrders.createdAt)],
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

    return NextResponse.json({ salesOrders: list, user });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("GET /api/sales-orders error:", err);
    return NextResponse.json(
      { error: "Failed to load sales orders" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const body = await request.json();
    const parsed = createSoSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const created = await createSalesOrder(parsed.data, user);

    const fullSo = await db.query.salesOrders.findFirst({
      where: eq(salesOrders.id, created.id),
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

    return NextResponse.json({ salesOrder: fullSo }, { status: 201 });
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
    console.error("POST /api/sales-orders error:", err);
    return NextResponse.json(
      { error: "Failed to create sales order" },
      { status: 500 }
    );
  }
}
