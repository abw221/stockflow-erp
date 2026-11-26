import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  auditLogs,
  products,
  purchaseOrderItems,
  purchaseOrders,
  salesOrderItems,
  salesOrders,
  stockMovements,
  suppliers,
  type PurchaseOrderStatus,
  type SalesOrderStatus,
} from "@/db/schema";
import { hasPermission, type SessionUser } from "@/lib/auth";

export class OrderServiceError extends Error {
  statusCode: number;
  details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "OrderServiceError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

export interface CreatePurchaseOrderInput {
  supplierId: number;
  expectedDate?: string | null;
  notes?: string | null;
  items: Array<{
    productId: number;
    quantity: number;
    unitCost: number;
  }>;
}

export interface CreateSalesOrderInput {
  customerName: string;
  customerEmail?: string | null;
  notes?: string | null;
  items: Array<{
    productId: number;
    quantity: number;
    unitPrice: number;
  }>;
}

function generateOrderCode(prefix: "PO" | "SO"): string {
  const year = new Date().getFullYear();
  const suffix = `${Date.now().toString().slice(-5)}${Math.floor(
    10 + Math.random() * 90
  )}`;
  return `${prefix}-${year}-${suffix}`;
}

const ALLOWED_PO_TRANSITIONS: Record<
  PurchaseOrderStatus,
  PurchaseOrderStatus[]
> = {
  DRAFT: ["PENDING_APPROVAL", "CANCELLED"],
  PENDING_APPROVAL: ["APPROVED", "CANCELLED"],
  APPROVED: ["RECEIVED"],
  RECEIVED: [],
  CANCELLED: [],
};

const ALLOWED_SO_TRANSITIONS: Record<SalesOrderStatus, SalesOrderStatus[]> = {
  PENDING: ["FULFILLED", "CANCELLED"],
  FULFILLED: [],
  CANCELLED: [],
};

export async function createPurchaseOrder(
  input: CreatePurchaseOrderInput,
  user: SessionUser
) {
  if (!hasPermission(user.role, "po:create")) {
    throw new OrderServiceError("You do not have permission to create purchase orders.", 403);
  }

  if (!input.items || input.items.length === 0) {
    throw new OrderServiceError("At least one line item is required.", 400);
  }

  return db.transaction(async (tx) => {
    const [supplier] = await tx
      .select()
      .from(suppliers)
      .where(
        and(
          eq(suppliers.id, input.supplierId),
          eq(suppliers.organizationId, user.organizationId)
        )
      )
      .limit(1);

    if (!supplier) {
      throw new OrderServiceError("Selected supplier not found.", 404);
    }

    const productIds = Array.from(new Set(input.items.map((i) => i.productId)));
    const foundProducts = await tx
      .select()
      .from(products)
      .where(
        and(
          inArray(products.id, productIds),
          eq(products.organizationId, user.organizationId)
        )
      );

    if (foundProducts.length !== productIds.length) {
      throw new OrderServiceError("One or more selected products do not exist.", 400);
    }

    let totalAmount = 0;
    for (const item of input.items) {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        throw new OrderServiceError("Item quantity must be a positive integer.", 400);
      }
      if (Number.isNaN(item.unitCost) || item.unitCost < 0) {
        throw new OrderServiceError("Item unit cost must be a non-negative number.", 400);
      }
      totalAmount += item.quantity * item.unitCost;
    }

    const poNumber = generateOrderCode("PO");
    const expectedDate = input.expectedDate ? new Date(input.expectedDate) : null;

    const [createdPo] = await tx
      .insert(purchaseOrders)
      .values({
        organizationId: user.organizationId,
        poNumber,
        supplierId: input.supplierId,
        status: "DRAFT",
        totalAmount: totalAmount.toFixed(2),
        notes: input.notes?.trim() || null,
        createdById: user.id,
        expectedDate:
          expectedDate && !Number.isNaN(expectedDate.getTime())
            ? expectedDate
            : null,
      })
      .returning();

    await tx.insert(purchaseOrderItems).values(
      input.items.map((item) => ({
        purchaseOrderId: createdPo.id,
        productId: item.productId,
        quantity: item.quantity,
        unitCost: item.unitCost.toFixed(2),
        receivedQty: 0,
      }))
    );

    await tx.insert(auditLogs).values({
      organizationId: user.organizationId,
      userId: user.id,
      action: "PO_CREATED",
      entityType: "PURCHASE_ORDER",
      entityId: String(createdPo.id),
      details: {
        poNumber: createdPo.poNumber,
        supplierId: createdPo.supplierId,
        itemCount: input.items.length,
        totalAmount: createdPo.totalAmount,
      },
    });

    return createdPo;
  });
}

export async function transitionPurchaseOrderStatus(
  poId: number,
  targetStatus: PurchaseOrderStatus,
  user: SessionUser
) {
  return db.transaction(async (tx) => {
    const po = await tx.query.purchaseOrders.findFirst({
      where: and(
        eq(purchaseOrders.id, poId),
        eq(purchaseOrders.organizationId, user.organizationId)
      ),
      with: {
        items: {
          with: {
            product: true,
          },
        },
      },
    });

    if (!po) {
      throw new OrderServiceError("Purchase order not found.", 404);
    }

    const allowedNext = ALLOWED_PO_TRANSITIONS[po.status] ?? [];
    if (!allowedNext.includes(targetStatus)) {
      throw new OrderServiceError(
        `Invalid status transition from ${po.status} to ${targetStatus}.`,
        400
      );
    }

    if (targetStatus === "APPROVED" && !hasPermission(user.role, "po:approve")) {
      throw new OrderServiceError(
        "Only Administrators and Procurement Managers can approve purchase orders.",
        403
      );
    }

    if (targetStatus === "RECEIVED" && !hasPermission(user.role, "po:receive")) {
      throw new OrderServiceError(
        "You do not have permission to receive purchase orders.",
        403
      );
    }

    const now = new Date();
    const updateValues: Partial<typeof purchaseOrders.$inferInsert> = {
      status: targetStatus,
      updatedAt: now,
    };

    if (targetStatus === "APPROVED") {
      updateValues.approvedById = user.id;
    }

    if (targetStatus === "RECEIVED") {
      updateValues.receivedAt = now;

      for (const item of po.items) {
        const [currentProduct] = await tx
          .select()
          .from(products)
          .where(eq(products.id, item.productId))
          .limit(1);

        if (!currentProduct) {
          throw new OrderServiceError(
            `Product #${item.productId} not found while receiving PO.`,
            404
          );
        }

        const previousQty = currentProduct.stockQty;
        const newQty = previousQty + item.quantity;

        await tx
          .update(products)
          .set({
            stockQty: sql`${products.stockQty} + ${item.quantity}`,
            updatedAt: now,
          })
          .where(eq(products.id, item.productId));

        await tx
          .update(purchaseOrderItems)
          .set({ receivedQty: item.quantity })
          .where(eq(purchaseOrderItems.id, item.id));

        await tx.insert(stockMovements).values({
          organizationId: user.organizationId,
          productId: item.productId,
          type: "IN_PO",
          quantityDelta: item.quantity,
          previousQty,
          newQty,
          referenceId: po.poNumber,
          reason: `Received from Purchase Order ${po.poNumber}`,
          performedById: user.id,
        });
      }
    }

    const [updatedPo] = await tx
      .update(purchaseOrders)
      .set(updateValues)
      .where(eq(purchaseOrders.id, po.id))
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: user.organizationId,
      userId: user.id,
      action: `PO_${targetStatus}`,
      entityType: "PURCHASE_ORDER",
      entityId: String(po.id),
      details: {
        poNumber: po.poNumber,
        fromStatus: po.status,
        toStatus: targetStatus,
        itemCount: po.items.length,
        totalAmount: po.totalAmount,
      },
    });

    return updatedPo;
  });
}

export async function createSalesOrder(
  input: CreateSalesOrderInput,
  user: SessionUser
) {
  if (!hasPermission(user.role, "so:create")) {
    throw new OrderServiceError("You do not have permission to create sales orders.", 403);
  }

  if (!input.customerName.trim()) {
    throw new OrderServiceError("Customer name is required.", 400);
  }

  if (!input.items || input.items.length === 0) {
    throw new OrderServiceError("At least one line item is required.", 400);
  }

  return db.transaction(async (tx) => {
    const productIds = Array.from(new Set(input.items.map((i) => i.productId)));
    const foundProducts = await tx
      .select()
      .from(products)
      .where(
        and(
          inArray(products.id, productIds),
          eq(products.organizationId, user.organizationId)
        )
      );

    if (foundProducts.length !== productIds.length) {
      throw new OrderServiceError("One or more selected products do not exist.", 400);
    }

    let totalAmount = 0;
    for (const item of input.items) {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
        throw new OrderServiceError("Item quantity must be a positive integer.", 400);
      }
      if (Number.isNaN(item.unitPrice) || item.unitPrice < 0) {
        throw new OrderServiceError("Item unit price must be a non-negative number.", 400);
      }
      totalAmount += item.quantity * item.unitPrice;
    }

    const orderNumber = generateOrderCode("SO");

    const [createdSo] = await tx
      .insert(salesOrders)
      .values({
        organizationId: user.organizationId,
        orderNumber,
        customerName: input.customerName.trim(),
        customerEmail: input.customerEmail?.trim() || null,
        status: "PENDING",
        totalAmount: totalAmount.toFixed(2),
        notes: input.notes?.trim() || null,
        createdById: user.id,
      })
      .returning();

    await tx.insert(salesOrderItems).values(
      input.items.map((item) => ({
        salesOrderId: createdSo.id,
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice.toFixed(2),
      }))
    );

    await tx.insert(auditLogs).values({
      organizationId: user.organizationId,
      userId: user.id,
      action: "SO_CREATED",
      entityType: "SALES_ORDER",
      entityId: String(createdSo.id),
      details: {
        orderNumber: createdSo.orderNumber,
        customerName: createdSo.customerName,
        itemCount: input.items.length,
        totalAmount: createdSo.totalAmount,
      },
    });

    return createdSo;
  });
}

export async function transitionSalesOrderStatus(
  soId: number,
  targetStatus: SalesOrderStatus,
  user: SessionUser
) {
  return db.transaction(async (tx) => {
    const so = await tx.query.salesOrders.findFirst({
      where: and(
        eq(salesOrders.id, soId),
        eq(salesOrders.organizationId, user.organizationId)
      ),
      with: {
        items: {
          with: {
            product: true,
          },
        },
      },
    });

    if (!so) {
      throw new OrderServiceError("Sales order not found.", 404);
    }

    const allowedNext = ALLOWED_SO_TRANSITIONS[so.status] ?? [];
    if (!allowedNext.includes(targetStatus)) {
      throw new OrderServiceError(
        `Invalid status transition from ${so.status} to ${targetStatus}.`,
        400
      );
    }

    if (targetStatus === "FULFILLED" && !hasPermission(user.role, "so:fulfill")) {
      throw new OrderServiceError(
        "You do not have permission to fulfill sales orders.",
        403
      );
    }

    const now = new Date();
    const updateValues: Partial<typeof salesOrders.$inferInsert> = {
      status: targetStatus,
      updatedAt: now,
    };

    if (targetStatus === "FULFILLED") {
      updateValues.fulfilledAt = now;

      // Aggregate required qty per product in case the same product appears multiple times
      const requiredByProduct = new Map<number, number>();
      for (const item of so.items) {
        requiredByProduct.set(
          item.productId,
          (requiredByProduct.get(item.productId) ?? 0) + item.quantity
        );
      }

      const productIds = Array.from(requiredByProduct.keys());
      const currentProducts = await tx
        .select()
        .from(products)
        .where(inArray(products.id, productIds));

      const productMap = new Map(currentProducts.map((p) => [p.id, p]));
      const shortfalls: Array<{
        productId: number;
        sku: string;
        name: string;
        available: number;
        requested: number;
      }> = [];

      for (const [productId, requiredQty] of requiredByProduct.entries()) {
        const prod = productMap.get(productId);
        if (!prod) {
          throw new OrderServiceError(
            `Product #${productId} not found while fulfilling order.`,
            404
          );
        }
        if (prod.stockQty < requiredQty) {
          shortfalls.push({
            productId: prod.id,
            sku: prod.sku,
            name: prod.name,
            available: prod.stockQty,
            requested: requiredQty,
          });
        }
      }

      if (shortfalls.length > 0) {
        const summary = shortfalls
          .map(
            (s) =>
              `${s.name} (${s.sku}): requested ${s.requested}, available ${s.available}`
          )
          .join("; ");
        throw new OrderServiceError(
          `Insufficient stock to fulfill ${so.orderNumber}: ${summary}`,
          409,
          { shortfalls }
        );
      }

      // Track running stock per product in case multiple line items reference the same product
      const runningStock = new Map(
        currentProducts.map((p) => [p.id, p.stockQty])
      );

      for (const item of so.items) {
        const previousQty = runningStock.get(item.productId) ?? 0;
        const newQty = previousQty - item.quantity;
        runningStock.set(item.productId, newQty);

        await tx
          .update(products)
          .set({
            stockQty: sql`${products.stockQty} - ${item.quantity}`,
            updatedAt: now,
          })
          .where(eq(products.id, item.productId));

        await tx.insert(stockMovements).values({
          organizationId: user.organizationId,
          productId: item.productId,
          type: "OUT_SALE",
          quantityDelta: -item.quantity,
          previousQty,
          newQty,
          referenceId: so.orderNumber,
          reason: `Fulfilled Sales Order ${so.orderNumber} for ${so.customerName}`,
          performedById: user.id,
        });
      }
    }

    const [updatedSo] = await tx
      .update(salesOrders)
      .set(updateValues)
      .where(eq(salesOrders.id, so.id))
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: user.organizationId,
      userId: user.id,
      action: `SO_${targetStatus}`,
      entityType: "SALES_ORDER",
      entityId: String(so.id),
      details: {
        orderNumber: so.orderNumber,
        customerName: so.customerName,
        fromStatus: so.status,
        toStatus: targetStatus,
        itemCount: so.items.length,
        totalAmount: so.totalAmount,
      },
    });

    return updatedSo;
  });
}
