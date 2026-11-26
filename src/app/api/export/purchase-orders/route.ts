import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { purchaseOrders, suppliers } from "@/db/schema";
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
        poNumber: purchaseOrders.poNumber,
        supplierName: suppliers.name,
        status: purchaseOrders.status,
        totalAmount: purchaseOrders.totalAmount,
        expectedDate: purchaseOrders.expectedDate,
        receivedAt: purchaseOrders.receivedAt,
        createdAt: purchaseOrders.createdAt,
        notes: purchaseOrders.notes,
      })
      .from(purchaseOrders)
      .leftJoin(suppliers, eq(purchaseOrders.supplierId, suppliers.id))
      .where(eq(purchaseOrders.organizationId, session.organizationId))
      .orderBy(desc(purchaseOrders.createdAt));

    const header = [
      "PO Number",
      "Supplier",
      "Status",
      "Total Amount",
      "Expected Date",
      "Received At",
      "Created At",
      "Notes",
    ];

    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          csvEscape(r.poNumber),
          csvEscape(r.supplierName ?? "Unknown"),
          csvEscape(r.status),
          csvEscape(r.totalAmount),
          csvEscape(r.expectedDate ? r.expectedDate.toISOString() : ""),
          csvEscape(r.receivedAt ? r.receivedAt.toISOString() : ""),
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
          'attachment; filename="stockflow-purchase-orders.csv"',
      },
    });
  } catch (error) {
    console.error("Failed to export purchase orders CSV:", error);
    return NextResponse.json(
      { error: "Failed to export purchase orders" },
      { status: 500 }
    );
  }
}
