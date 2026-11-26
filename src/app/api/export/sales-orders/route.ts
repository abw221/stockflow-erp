import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { salesOrders } from "@/db/schema";
import { requireAuth } from "@/lib/auth";

function csvEscape(value: string | number | null | undefined): string {
  const str = value == null ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET() {
  let session;
  try {
    session = await requireAuth();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rows = await db
      .select({
        orderNumber: salesOrders.orderNumber,
        customerName: salesOrders.customerName,
        customerEmail: salesOrders.customerEmail,
        status: salesOrders.status,
        totalAmount: salesOrders.totalAmount,
        fulfilledAt: salesOrders.fulfilledAt,
        createdAt: salesOrders.createdAt,
        notes: salesOrders.notes,
      })
      .from(salesOrders)
      .where(eq(salesOrders.organizationId, session.organizationId))
      .orderBy(desc(salesOrders.createdAt));

    const header = [
      "Order Number",
      "Customer Name",
      "Customer Email",
      "Status",
      "Total Amount",
      "Fulfilled At",
      "Created At",
      "Notes",
    ];

    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          csvEscape(r.orderNumber),
          csvEscape(r.customerName),
          csvEscape(r.customerEmail ?? ""),
          csvEscape(r.status),
          csvEscape(r.totalAmount),
          csvEscape(r.fulfilledAt ? r.fulfilledAt.toISOString() : ""),
          csvEscape(r.createdAt.toISOString()),
          csvEscape(r.notes ?? ""),
        ].join(",")
      ),
    ];

    return new NextResponse(lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="stockflow-sales-orders.csv"',
      },
    });
  } catch (error) {
    console.error("Failed to export sales orders CSV:", error);
    return NextResponse.json(
      { error: "Failed to export sales orders" },
      { status: 500 }
    );
  }
}
