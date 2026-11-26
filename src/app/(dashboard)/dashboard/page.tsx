import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import {
  DollarSign,
  AlertTriangle,
  ClipboardCheck,
  TrendingUp,
  Download,
  ArrowUpRight,
  ArrowDownRight,
  SlidersHorizontal,
  ArrowRight,
} from "lucide-react";
import { db } from "@/db";
import {
  products,
  categories,
  purchaseOrders,
  salesOrders,
  stockMovements,
  users,
} from "@/db/schema";
import { getSession, ROLE_LABELS } from "@/lib/auth";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  DashboardCharts,
  type MonthlyMetric,
  type CategoryInventoryMetric,
} from "@/components/dashboard-charts";

export const dynamic = "force-dynamic";

function getLastSixMonthBuckets(): { key: string; label: string }[] {
  const now = new Date();
  const buckets: { key: string; label: string }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = new Intl.DateTimeFormat("id-ID", {
      month: "short",
      year: "2-digit",
    }).format(d);
    buckets.push({ key, label });
  }
  return buckets;
}

function toMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export default async function DashboardPage() {
  const session = await getSession();
  const orgId = session?.organizationId ?? 1;

  const [allProducts, allPOs, allSOs, recentMovements] = await Promise.all([
    db
      .select({
        id: products.id,
        sku: products.sku,
        name: products.name,
        stockQty: products.stockQty,
        reorderPoint: products.reorderPoint,
        unitCost: products.unitCost,
        unitPrice: products.unitPrice,
        categoryName: categories.name,
      })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(eq(products.organizationId, orgId)),

    db
      .select({
        id: purchaseOrders.id,
        status: purchaseOrders.status,
        totalAmount: purchaseOrders.totalAmount,
        createdAt: purchaseOrders.createdAt,
      })
      .from(purchaseOrders)
      .where(eq(purchaseOrders.organizationId, orgId)),

    db
      .select({
        id: salesOrders.id,
        status: salesOrders.status,
        totalAmount: salesOrders.totalAmount,
        createdAt: salesOrders.createdAt,
      })
      .from(salesOrders)
      .where(eq(salesOrders.organizationId, orgId)),

    db
      .select({
        id: stockMovements.id,
        type: stockMovements.type,
        quantityDelta: stockMovements.quantityDelta,
        previousQty: stockMovements.previousQty,
        newQty: stockMovements.newQty,
        referenceId: stockMovements.referenceId,
        reason: stockMovements.reason,
        createdAt: stockMovements.createdAt,
        productName: products.name,
        productSku: products.sku,
        performedByName: users.name,
      })
      .from(stockMovements)
      .leftJoin(products, eq(stockMovements.productId, products.id))
      .leftJoin(users, eq(stockMovements.performedById, users.id))
      .where(eq(stockMovements.organizationId, orgId))
      .orderBy(desc(stockMovements.createdAt))
      .limit(10),
  ]);

  // 1. KPI: Total Inventory Value & Low Stock
  let totalInventoryValue = 0;
  let totalUnits = 0;
  const categoryMap = new Map<string, { value: number; itemCount: number }>();

  for (const p of allProducts) {
    const val = p.stockQty * parseFloat(p.unitCost);
    totalInventoryValue += val;
    totalUnits += p.stockQty;
    const cat = p.categoryName ?? "Uncategorized";
    const existing = categoryMap.get(cat) ?? { value: 0, itemCount: 0 };
    existing.value += val;
    existing.itemCount += 1;
    categoryMap.set(cat, existing);
  }

  const categoryData: CategoryInventoryMetric[] = Array.from(
    categoryMap.entries()
  )
    .map(([name, info]) => ({
      name,
      value: Math.round(info.value * 100) / 100,
      itemCount: info.itemCount,
    }))
    .sort((a, b) => b.value - a.value);

  const lowStockProducts = allProducts
    .filter((p) => p.stockQty <= p.reorderPoint)
    .sort((a, b) => a.stockQty - a.reorderPoint - (b.stockQty - b.reorderPoint));

  // 2. KPI: Pending PO Approvals
  const pendingPoCount = allPOs.filter(
    (po) => po.status === "PENDING_APPROVAL"
  ).length;

  // 3. KPI: Monthly Revenue & 6-Month Chart Data
  const buckets = getLastSixMonthBuckets();
  const currentMonthKey = buckets[buckets.length - 1].key;
  const currentMonthLabel = buckets[buckets.length - 1].label;

  const monthlyMap = new Map<
    string,
    { month: string; procurement: number; revenue: number }
  >();
  for (const b of buckets) {
    monthlyMap.set(b.key, { month: b.label, procurement: 0, revenue: 0 });
  }

  for (const po of allPOs) {
    if (po.status === "CANCELLED") continue;
    const key = toMonthKey(new Date(po.createdAt));
    const entry = monthlyMap.get(key);
    if (entry) {
      entry.procurement += parseFloat(po.totalAmount);
    }
  }

  let currentMonthRevenue = 0;
  for (const so of allSOs) {
    if (so.status === "CANCELLED") continue;
    const amount = parseFloat(so.totalAmount);
    const key = toMonthKey(new Date(so.createdAt));
    if (key === currentMonthKey) {
      currentMonthRevenue += amount;
    }
    const entry = monthlyMap.get(key);
    if (entry) {
      entry.revenue += amount;
    }
  }

  const monthlyData: MonthlyMetric[] = buckets.map((b) => {
    const entry = monthlyMap.get(b.key)!;
    return {
      month: entry.month,
      procurement: Math.round(entry.procurement * 100) / 100,
      revenue: Math.round(entry.revenue * 100) / 100,
    };
  });

  return (
    <div className="space-y-6">
      {/* Header + Export Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dasbor Eksekutif
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Selamat datang kembali,{" "}
            <span className="font-medium text-slate-700">
              {session?.name ?? "Pengguna"}
            </span>{" "}
            ({session ? ROLE_LABELS[session.role] : "Tamu"}). Ringkasan stok,
            pengadaan, dan penjualan secara real-time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/export/inventory"
            download
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            CSV Inventaris
          </a>
          <a
            href="/api/export/purchase-orders"
            download
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            CSV PO
          </a>
          <a
            href="/api/export/sales-orders"
            download
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-slate-500" />
            CSV Penjualan
          </a>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Total Nilai Inventaris
            </span>
            <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">
            {formatCurrency(totalInventoryValue)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {allProducts.length} SKU &middot; {totalUnits.toLocaleString("id-ID")}{" "}
            unit tersedia
          </p>
        </div>

        <Link
          href="/inventory"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-amber-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Peringatan Stok Menipis
            </span>
            <div
              className={`rounded-lg p-2 ${
                lowStockProducts.length > 0
                  ? "bg-amber-50 text-amber-600"
                  : "bg-emerald-50 text-emerald-600"
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">
            {lowStockProducts.length}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {lowStockProducts.length > 0
              ? "Item di bawah atau sama dengan batas pesan ulang"
              : "Semua SKU aman"}
          </p>
        </Link>

        <Link
          href="/purchase-orders"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-indigo-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              PO Menunggu Persetujuan
            </span>
            <div className="rounded-lg bg-sky-50 p-2 text-sky-600">
              <ClipboardCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">
            {pendingPoCount}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Menunggu tinjauan manajer atau admin
          </p>
        </Link>

        <Link
          href="/sales-orders"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-emerald-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Pendapatan Bulan Ini ({currentMonthLabel})
            </span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900">
            {formatCurrency(currentMonthRevenue)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Pesanan penjualan aktif &amp; terpenuhi
          </p>
        </Link>
      </div>

      {/* Recharts Analytics */}
      <DashboardCharts monthlyData={monthlyData} categoryData={categoryData} />

      {/* Bottom Panels: Low-Stock Alerts & Recent Stock Movements */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Low-Stock Alerts Table */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Peringatan Stok Menipis
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Produk yang perlu segera dipesan ulang
              </p>
            </div>
            <Link
              href="/purchase-orders"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Buat PO
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {lowStockProducts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No low-stock items. All inventory levels are above reorder points.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-6 py-3 font-medium">Product</th>
                    <th className="px-4 py-3 font-medium">Stock / Reorder</th>
                    <th className="px-6 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lowStockProducts.slice(0, 8).map((item) => {
                    const isCritical = item.stockQty === 0;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3">
                          <div className="font-medium text-slate-900">
                            {item.name}
                          </div>
                          <div className="text-xs text-slate-500">
                            {item.sku} &middot;{" "}
                            {item.categoryName ?? "Uncategorized"}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isCritical
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {item.stockQty} / {item.reorderPoint}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right">
                          <Link
                            href="/purchase-orders"
                            className="inline-flex items-center rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 transition-colors"
                          >
                            Reorder
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Stock Movements / Activity Feed */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Recent Stock Movements
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Latest inbound, outbound, and manual stock adjustments
              </p>
            </div>
            <Link
              href="/inventory"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              View Inventory
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentMovements.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No stock movements recorded yet.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentMovements.map((m) => {
                const isPositive = m.quantityDelta > 0;
                const Icon =
                  m.type === "IN_PO"
                    ? ArrowDownRight
                    : m.type === "OUT_SALE"
                      ? ArrowUpRight
                      : SlidersHorizontal;
                const badgeClass =
                  m.type === "IN_PO"
                    ? "bg-emerald-50 text-emerald-700"
                    : m.type === "OUT_SALE"
                      ? "bg-indigo-50 text-indigo-700"
                      : "bg-amber-50 text-amber-700";

                return (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-4 px-6 py-3.5 hover:bg-slate-50/70"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`rounded-lg p-2 shrink-0 ${badgeClass}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900">
                          {m.productName ?? "Unknown Product"}{" "}
                          <span className="text-xs font-normal text-slate-400">
                            ({m.productSku ?? "N/A"})
                          </span>
                        </div>
                        <div className="truncate text-xs text-slate-500">
                          {m.type.replace("_", " ")}
                          {m.referenceId ? ` · ${m.referenceId}` : ""}
                          {m.performedByName ? ` · ${m.performedByName}` : ""}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-sm font-semibold ${
                          isPositive ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {isPositive ? `+${m.quantityDelta}` : m.quantityDelta}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {m.previousQty} &rarr; {m.newQty} &middot;{" "}
                        {formatDate(m.createdAt)}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
