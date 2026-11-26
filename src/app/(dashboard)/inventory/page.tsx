"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Search,
  Plus,
  Download,
  AlertTriangle,
  SlidersHorizontal,
  History,
  Pencil,
  Trash2,
  X,
  Loader2,
  Package,
} from "lucide-react";
import type { UserRole } from "@/db/schema";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

interface Category {
  id: number;
  name: string;
  description: string | null;
}

interface ProductRow {
  id: number;
  sku: string;
  name: string;
  description: string | null;
  categoryId: number;
  categoryName: string | null;
  stockQty: number;
  reorderPoint: number;
  unitCost: string;
  unitPrice: string;
}

interface MovementRow {
  id: number;
  type: "IN_PO" | "OUT_SALE" | "ADJUSTMENT";
  quantityDelta: number;
  previousQty: number;
  newQty: number;
  referenceId: string | null;
  reason: string | null;
  performedByName: string | null;
  createdAt: string;
}

export default function InventoryPage() {
  const [role, setRole] = useState<UserRole | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Add / Edit Product Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRow | null>(null);
  const [formState, setFormState] = useState({
    sku: "",
    name: "",
    description: "",
    categoryId: "",
    stockQty: "0",
    reorderPoint: "10",
    unitCost: "0.00",
    unitPrice: "0.00",
  });
  const [savingProduct, setSavingProduct] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Stock Adjustment Modal
  const [adjustTarget, setAdjustTarget] = useState<ProductRow | null>(null);
  const [adjustDelta, setAdjustDelta] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustRef, setAdjustRef] = useState("");
  const [adjusting, setAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);

  // Stock Movement History Drawer
  const [historyProduct, setHistoryProduct] = useState<ProductRow | null>(null);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const canWrite = role === "ADMIN" || role === "MANAGER";
  const canDelete = role === "ADMIN";

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (categoryFilter !== "all") params.set("categoryId", categoryFilter);
      if (lowStockOnly) params.set("lowStock", "true");

      const res = await fetch(`/api/inventory?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load inventory");
      const data = await res.json();
      setProducts(data.products ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, lowStockOnly]);

  useEffect(() => {
    async function init() {
      const [meRes, catRes] = await Promise.all([
        fetch("/api/auth/me"),
        fetch("/api/categories"),
      ]);
      if (meRes.ok) {
        const meData = await meRes.json();
        setRole(meData.user?.role ?? null);
      }
      if (catRes.ok) {
        const catData = await catRes.json();
        setCategories(catData.categories ?? []);
      }
    }
    init();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchInventory();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchInventory]);

  function openAddModal() {
    setEditingProduct(null);
    setFormError(null);
    setFormState({
      sku: "",
      name: "",
      description: "",
      categoryId: categories[0] ? String(categories[0].id) : "",
      stockQty: "0",
      reorderPoint: "10",
      unitCost: "0.00",
      unitPrice: "0.00",
    });
    setProductModalOpen(true);
  }

  function openEditModal(product: ProductRow) {
    setEditingProduct(product);
    setFormError(null);
    setFormState({
      sku: product.sku,
      name: product.name,
      description: product.description ?? "",
      categoryId: String(product.categoryId),
      stockQty: String(product.stockQty),
      reorderPoint: String(product.reorderPoint),
      unitCost: product.unitCost,
      unitPrice: product.unitPrice,
    });
    setProductModalOpen(true);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSavingProduct(true);
    setFormError(null);

    try {
      const url = editingProduct
        ? `/api/inventory/${editingProduct.id}`
        : "/api/inventory";
      const method = editingProduct ? "PATCH" : "POST";

      const payload = editingProduct
        ? {
            sku: formState.sku,
            name: formState.name,
            description: formState.description || null,
            categoryId: Number(formState.categoryId),
            reorderPoint: Number(formState.reorderPoint),
            unitCost: Number(formState.unitCost),
            unitPrice: Number(formState.unitPrice),
          }
        : {
            sku: formState.sku,
            name: formState.name,
            description: formState.description || null,
            categoryId: Number(formState.categoryId),
            stockQty: Number(formState.stockQty),
            reorderPoint: Number(formState.reorderPoint),
            unitCost: Number(formState.unitCost),
            unitPrice: Number(formState.unitPrice),
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Failed to save product");
        return;
      }

      setProductModalOpen(false);
      await fetchInventory();
    } catch {
      setFormError("Network error while saving product");
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleDeleteProduct(product: ProductRow) {
    if (!confirm(`Delete product ${product.sku} (${product.name})?`)) return;

    const res = await fetch(`/api/inventory/${product.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = await res.json();
      alert(data.error ?? "Failed to delete product");
      return;
    }
    await fetchInventory();
  }

  function openAdjustModal(product: ProductRow) {
    setAdjustTarget(product);
    setAdjustDelta("");
    setAdjustReason("");
    setAdjustRef("");
    setAdjustError(null);
  }

  async function handleAdjustStock(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustTarget) return;

    setAdjusting(true);
    setAdjustError(null);
    try {
      const res = await fetch(`/api/inventory/${adjustTarget.id}/adjust`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quantityDelta: Number(adjustDelta),
          reason: adjustReason,
          referenceId: adjustRef || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdjustError(data.error ?? "Adjustment failed");
        return;
      }
      setAdjustTarget(null);
      await fetchInventory();
    } catch {
      setAdjustError("Network error while adjusting stock");
    } finally {
      setAdjusting(false);
    }
  }

  async function openHistoryDrawer(product: ProductRow) {
    setHistoryProduct(product);
    setLoadingHistory(true);
    setMovements([]);
    try {
      const res = await fetch(`/api/inventory/${product.id}`);
      if (res.ok) {
        const data = await res.json();
        setMovements(data.movements ?? []);
      }
    } finally {
      setLoadingHistory(false);
    }
  }

  const lowStockCount = products.filter(
    (p) => p.stockQty <= p.reorderPoint
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Inventory Catalog
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Monitor stock levels, reorder thresholds, and audit-logged stock
            movements.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <a
            href="/api/export/inventory"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Download className="h-4 w-4 text-slate-500" />
            Export CSV
          </a>
          {canWrite && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-colors cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Product
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by SKU or product name..."
              className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setLowStockOnly((prev) => !prev)}
          className={cn(
            "inline-flex items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer",
            lowStockOnly
              ? "border-amber-300 bg-amber-50 text-amber-800"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          )}
        >
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          Low Stock Only ({lowStockCount})
        </button>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {error ? (
          <div className="p-8 text-center text-sm text-red-600">{error}</div>
        ) : loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading inventory...
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <Package className="h-10 w-10 text-slate-300 mb-3" />
            <div className="text-sm font-medium text-slate-900">
              No products found
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Try adjusting your search or filter criteria.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">On Hand</th>
                  <th className="px-4 py-3 text-right">Reorder Pt</th>
                  <th className="px-4 py-3 text-right">Unit Cost</th>
                  <th className="px-4 py-3 text-right">Unit Price</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((product) => {
                  const isLow = product.stockQty <= product.reorderPoint;
                  return (
                    <tr
                      key={product.id}
                      className="hover:bg-slate-50/75 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                        {product.sku}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {product.name}
                        </div>
                        {product.description && (
                          <div className="text-xs text-slate-500 line-clamp-1">
                            {product.description}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {product.categoryName ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                            isLow
                              ? "bg-red-50 text-red-700 border border-red-200"
                              : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          )}
                        >
                          {isLow && <AlertTriangle className="h-3 w-3" />}
                          {product.stockQty}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {product.reorderPoint}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {formatCurrency(product.unitCost)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-900">
                        {formatCurrency(product.unitPrice)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openHistoryDrawer(product)}
                            title="Stock movement history"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                          >
                            <History className="h-4 w-4" />
                          </button>
                          {canWrite && (
                            <>
                              <button
                                type="button"
                                onClick={() => openAdjustModal(product)}
                                title="Adjust stock"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-700 transition-colors cursor-pointer"
                              >
                                <SlidersHorizontal className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(product)}
                                title="Edit product"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(product)}
                              title="Delete product"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingProduct ? "Edit Product" : "Add New Product"}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-6 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    SKU *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.sku}
                    onChange={(e) =>
                      setFormState({ ...formState, sku: e.target.value })
                    }
                    placeholder="ELC-1005"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category *
                  </label>
                  <select
                    required
                    value={formState.categoryId}
                    onChange={(e) =>
                      setFormState({ ...formState, categoryId: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">Select category</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  value={formState.name}
                  onChange={(e) =>
                    setFormState({ ...formState, name: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={formState.description}
                  onChange={(e) =>
                    setFormState({ ...formState, description: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {!editingProduct && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Initial Qty
                    </label>
                    <input
                      type="number"
                      min={0}
                      required
                      value={formState.stockQty}
                      onChange={(e) =>
                        setFormState({ ...formState, stockQty: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Reorder Pt
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formState.reorderPoint}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        reorderPoint: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unit Cost ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={formState.unitCost}
                    onChange={(e) =>
                      setFormState({ ...formState, unitCost: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unit Price ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    required
                    value={formState.unitPrice}
                    onChange={(e) =>
                      setFormState({ ...formState, unitPrice: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {savingProduct && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingProduct ? "Save Changes" : "Create Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Stock Adjustment Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Adjust Stock
                </h2>
                <p className="text-xs text-slate-500">
                  {adjustTarget.sku} — Current On Hand:{" "}
                  <span className="font-semibold text-slate-900">
                    {adjustTarget.stockQty}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAdjustStock} className="p-6 space-y-4">
              {adjustError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {adjustError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Quantity Delta (+ to add, - to remove) *
                </label>
                <input
                  type="number"
                  required
                  value={adjustDelta}
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  placeholder="e.g. +10 or -5"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reason *
                </label>
                <input
                  type="text"
                  required
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Cycle count reconciliation, damaged stock, etc."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Reference ID (Optional)
                </label>
                <input
                  type="text"
                  value={adjustRef}
                  onChange={(e) => setAdjustRef(e.target.value)}
                  placeholder="CYCLE-2026-W12"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjusting}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {adjusting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Apply Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Movement History Drawer */}
      {historyProduct && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Stock Movement History
                </h2>
                <p className="text-xs text-slate-500">
                  {historyProduct.sku} · {historyProduct.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryProduct(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingHistory ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading movements...
                </div>
              ) : movements.length === 0 ? (
                <div className="text-center py-12 text-sm text-slate-500">
                  No stock movements recorded for this product yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {movements.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl border border-slate-200 p-4 bg-slate-50/50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            m.type === "IN_PO"
                              ? "bg-emerald-100 text-emerald-800"
                              : m.type === "OUT_SALE"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-amber-100 text-amber-800"
                          )}
                        >
                          {m.type}
                        </span>
                        <span
                          className={cn(
                            "font-mono text-sm font-bold",
                            m.quantityDelta > 0
                              ? "text-emerald-700"
                              : "text-red-700"
                          )}
                        >
                          {m.quantityDelta > 0
                            ? `+${m.quantityDelta}`
                            : m.quantityDelta}
                        </span>
                      </div>

                      <div className="mt-2 text-xs text-slate-700">
                        {m.reason ?? "No reason specified"}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          Qty: {m.previousQty} →{" "}
                          <strong className="text-slate-800">{m.newQty}</strong>
                          {m.referenceId ? ` · Ref: ${m.referenceId}` : ""}
                        </span>
                        <span>
                          {m.performedByName ?? "System"} ·{" "}
                          {formatDate(m.createdAt)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
