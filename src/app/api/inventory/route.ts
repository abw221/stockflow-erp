import { NextResponse } from "next/server";
import { and, asc, eq, ilike, lte, or, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { products, categories, auditLogs } from "@/db/schema";
import { getSession } from "@/lib/auth";

const createProductSchema = z.object({
  sku: z.string().trim().min(1, "SKU is required").max(64),
  name: z.string().trim().min(1, "Product name is required").max(200),
  description: z.string().trim().max(1000).optional().nullable(),
  categoryId: z.coerce.number().int().positive("Category is required"),
  stockQty: z.coerce.number().int().min(0, "Stock quantity cannot be negative").default(0),
  reorderPoint: z.coerce.number().int().min(0, "Reorder point cannot be negative").default(10),
  unitCost: z.coerce.number().min(0, "Unit cost cannot be negative"),
  unitPrice: z.coerce.number().min(0, "Unit price cannot be negative"),
});

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim() ?? "";
    const categoryIdParam = searchParams.get("categoryId");
    const lowStockOnly = searchParams.get("lowStock") === "true";

    const conditions: SQL[] = [eq(products.organizationId, session.organizationId)];

    if (search) {
      const pattern = `%${search}%`;
      const searchCond = or(
        ilike(products.name, pattern),
        ilike(products.sku, pattern)
      );
      if (searchCond) conditions.push(searchCond);
    }

    if (categoryIdParam && categoryIdParam !== "all") {
      const catId = Number(categoryIdParam);
      if (Number.isInteger(catId) && catId > 0) {
        conditions.push(eq(products.categoryId, catId));
      }
    }

    if (lowStockOnly) {
      conditions.push(lte(products.stockQty, products.reorderPoint));
    }

    const rows = await db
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
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(products.sku));

    return NextResponse.json({ products: rows });
  } catch (error) {
    console.error("GET /api/inventory error:", error);
    return NextResponse.json(
      { error: "Failed to load inventory" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.role !== "ADMIN" && session.role !== "MANAGER") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Invalid product data" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const [created] = await db
      .insert(products)
      .values({
        organizationId: session.organizationId,
        sku: data.sku.toUpperCase(),
        name: data.name,
        description: data.description ?? null,
        categoryId: data.categoryId,
        stockQty: data.stockQty,
        reorderPoint: data.reorderPoint,
        unitCost: data.unitCost.toFixed(2),
        unitPrice: data.unitPrice.toFixed(2),
      })
      .returning();

    await db.insert(auditLogs).values({
      organizationId: session.organizationId,
      userId: session.id,
      action: "CREATE_PRODUCT",
      entityType: "PRODUCT",
      entityId: String(created.id),
      details: { sku: created.sku, name: created.name, stockQty: created.stockQty },
    });

    return NextResponse.json({ product: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/inventory error:", error);
    return NextResponse.json(
      { error: "Failed to create product (SKU may already exist)" },
      { status: 500 }
    );
  }
}
