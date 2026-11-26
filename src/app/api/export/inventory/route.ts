import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { categories, products } from "@/db/schema";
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
        sku: products.sku,
        name: products.name,
        category: categories.name,
        stockQty: products.stockQty,
        reorderPoint: products.reorderPoint,
        unitCost: products.unitCost,
        unitPrice: products.unitPrice,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(eq(products.organizationId, session.organizationId))
      .orderBy(asc(products.sku));

    const header = [
      "SKU",
      "Name",
      "Category",
      "Stock Qty",
      "Reorder Point",
      "Unit Cost",
      "Unit Price",
      "Stock Value",
      "Updated At",
    ];

    const lines = [
      header.join(","),
      ...rows.map((r) => {
        const stockValue = (r.stockQty * parseFloat(r.unitCost)).toFixed(2);
        return [
          csvEscape(r.sku),
          csvEscape(r.name),
          csvEscape(r.category ?? "Uncategorized"),
          csvEscape(r.stockQty),
          csvEscape(r.reorderPoint),
          csvEscape(r.unitCost),
          csvEscape(r.unitPrice),
          csvEscape(stockValue),
          csvEscape(r.updatedAt.toISOString()),
        ].join(",");
      }),
    ];

    return new NextResponse(lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="stockflow-inventory.csv"',
      },
    });
  } catch (error) {
    console.error("Failed to export inventory CSV:", error);
    return NextResponse.json(
      { error: "Failed to export inventory" },
      { status: 500 }
    );
  }
}
