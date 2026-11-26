"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ShoppingCart,
  Plus,
  Download,
  CheckCircle2,
  XCircle,
  Loader2,
  Trash2,
  AlertTriangle,
  Search,
  ChevronDown,
  ChevronUp,
  X,
  PackageCheck,
} from "lucide-react";
import type { SalesOrderStatus } from "@/db/schema";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

interface ProductOption {
  id: number;
  sku: string;
  name: string;
  stockQty: number;
  unitPrice: string;
}

interface SalesOrderRecord {
  id: number;
  orderNumber: string;
  customerName: string;
  customerEmail: string | null;
  status: SalesOrderStatus;
  totalAmount: string;
  notes: string | null;
  fulfilledAt: string | null;
  createdAt: string;
  createdBy: { id: number; name: string; email: string };
  items: Array<{
    id: number;
    productId: number;
    quantity: number;
    unitPrice: string;
    product: ProductOption;
  }>;
}

interface StockShortfall {
  productId: number;
  sku: string;
  name: string;
  available: number;
  requested: number;
}

const STATUS_META: Record<
  SalesOrderStatus,
  { label: string; badgeClass: string }
> = {
  PENDING: {
    label: "Pending",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  FULFILLED: {
    label: "Fulfilled",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
  },
};

const FILTER_TABS: Array<{ key: "ALL" | SalesOrderStatus; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "PENDING", label: "Pending" },
  { key: "FULFILLED", label: "Fulfilled" },
  { key: "CANCELLED", label: "Cancelled" },
];

interface DraftLineItem {
  productId: string;
  quantity: string;
  unitPrice: string;
}

export default function SalesOrdersPage() {
  const [orders, setOrders] = useState<SalesOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"ALL" | SalesOrderStatus>("ALL");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shortfalls, setShortfalls] = useState<StockShortfall[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [lineItems, setLineItems] = useState<DraftLineItem[]>([
    { productId: "", quantity: "1", unitPrice: "" },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sales-orders", { cache: "no-store" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to load sales orders");
      }
      const data = await res.json();
      setOrders(data.salesOrders ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load sales orders");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function loadProducts() {
    try {
      const res = await fetch("/api/inventory", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data)
          ? data
          : data.products ?? data.data ?? [];
        setProducts(list);
      }
    } catch {
      // ignore
    }
  }

  function openCreateModal() {
    setErrorMsg(null);
    setShortfalls([]);
    setSuccessMsg(null);
    setCustomerName("");
    setCustomerEmail("");
    setNotes("");
    setLineItems([{ productId: "", quantity: "1", unitPrice: "" }]);
    setModalOpen(true);
    loadProducts();
  }

  function updateLineItem(index: number, field: keyof DraftLineItem, value: string) {
    setLineItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const next = { ...item, [field]: value };
        if (field === "productId") {
          const prod = products.find((p) => String(p.id) === value);
          if (prod) {
            next.unitPrice = String(prod.unitPrice);
          }
        }
        return next;
      })
    );
  }

  function addLineItem() {
    setLineItems((prev) => [...prev, { productId: "", quantity: "1", unitPrice: "" }]);
  }

  function removeLineItem(index: number) {
    setLineItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  }

  const draftTotal = useMemo(() => {
    return lineItems.reduce((sum, item) => {
      const qty = parseInt(item.quantity, 10) || 0;
      const price = parseFloat(item.unitPrice) || 0;
      return sum + qty * price;
    }, 0);
  }, [lineItems]);

  async function handleCreateSo(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setShortfalls([]);
    setSuccessMsg(null);

    if (!customerName.trim()) {
      setErrorMsg("Customer name is required.");
      return;
    }

    const parsedItems = lineItems
      .filter((i) => i.productId)
      .map((i) => ({
        productId: Number(i.productId),
        quantity: parseInt(i.quantity, 10),
        unitPrice: parseFloat(i.unitPrice),
      }));

    if (parsedItems.length === 0) {
      setErrorMsg("Please add at least one product line item.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/sales-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim() || null,
          notes: notes.trim() || null,
          items: parsedItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create sales order");
      }
      setModalOpen(false);
      setSuccessMsg(`Created Sales Order ${data.salesOrder?.orderNumber ?? ""}`);
      await loadOrders();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create sales order");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTransition(soId: number, targetStatus: SalesOrderStatus) {
    setErrorMsg(null);
    setShortfalls([]);
    setSuccessMsg(null);
    setActionLoadingId(soId);
    try {
      const res = await fetch(`/api/sales-orders/${soId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: targetStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (Array.isArray(data.details?.shortfalls)) {
          setShortfalls(data.details.shortfalls);
        }
        throw new Error(data.error || "Failed to update sales order");
      }
      setSuccessMsg(
        `Sales Order ${data.salesOrder?.orderNumber ?? ""} marked as ${
          STATUS_META[targetStatus].label
        }.`
      );
      await loadOrders();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setActionLoadingId(null);
    }
  }

  const filteredOrders = useMemo(() => {
    return orders.filter((so) => {
      if (statusFilter !== "ALL" && so.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchNum = so.orderNumber.toLowerCase().includes(q);
        const matchCust = so.customerName.toLowerCase().includes(q);
        if (!matchNum && !matchCust) return false;
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
            <ShoppingCart className="h-6 w-6 text-indigo-600" />
            Sales Orders
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Create customer orders and atomically deduct inventory upon fulfillment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/export/sales-orders"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Download className="h-4 w-4 text-slate-500" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Create Sales Order
          </button>
        </div>
      </div>

      {/* Insufficient Stock / Error Banner */}
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-rose-600" />
              <div className="font-medium">{errorMsg}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setShortfalls([]);
              }}
              className="text-rose-500 hover:text-rose-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {shortfalls.length > 0 && (
            <div className="ml-6 rounded-lg border border-rose-200 bg-white p-3 text-xs space-y-1">
              <div className="font-semibold text-rose-800">
                Stock Shortfall Details:
              </div>
              {shortfalls.map((s) => (
                <div
                  key={s.productId}
                  className="flex items-center justify-between text-slate-700"
                >
                  <span>
                    {s.name} <span className="text-slate-400">({s.sku})</span>
                  </span>
                  <span>
                    Requested{" "}
                    <strong className="text-rose-700">{s.requested}</strong> /
                    Available{" "}
                    <strong className="text-slate-900">{s.available}</strong>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {successMsg && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-500 hover:text-emerald-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FILTER_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SO # or customer..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            <span className="text-sm">Loading sales orders...</span>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-16 text-center">
            <ShoppingCart className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              No sales orders found
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Create a sales order to track and fulfill customer shipments.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((so) => {
                  const meta = STATUS_META[so.status];
                  const isBusy = actionLoadingId === so.id;
                  const isExpanded = expandedId === so.id;

                  return (
                    <tr key={so.id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3.5 align-top">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId(isExpanded ? null : so.id)
                          }
                          className="inline-flex items-center gap-1.5 font-semibold text-slate-900 hover:text-indigo-600 cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-slate-400" />
                          )}
                          <span>{so.orderNumber}</span>
                        </button>
                        {isExpanded && (
                          <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                            <div className="font-semibold text-slate-700">
                              Line Items
                            </div>
                            {so.items.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-4 text-slate-600"
                              >
                                <span>
                                  {item.product?.name ?? `Product #${item.productId}`}{" "}
                                  <span className="text-slate-400">
                                    ({item.product?.sku} • In stock:{" "}
                                    {item.product?.stockQty})
                                  </span>
                                </span>
                                <span className="font-medium text-slate-800 whitespace-nowrap">
                                  {item.quantity} × {formatCurrency(item.unitPrice)}
                                </span>
                              </div>
                            ))}
                            {so.notes && (
                              <div className="pt-1.5 border-t border-slate-200 text-slate-500">
                                Notes: {so.notes}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-medium text-slate-900">
                          {so.customerName}
                        </div>
                        {so.customerEmail && (
                          <div className="text-xs text-slate-500">
                            {so.customerEmail}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                            meta.badgeClass
                          )}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top text-slate-600">
                        {so.items.length} item{so.items.length === 1 ? "" : "s"}
                      </td>
                      <td className="px-4 py-3.5 align-top text-right font-semibold text-slate-900">
                        {formatCurrency(so.totalAmount)}
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-slate-500">
                        <div>{formatDate(so.createdAt)}</div>
                        {so.fulfilledAt && (
                          <div className="text-emerald-600">
                            Fulfilled {formatDate(so.fulfilledAt)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top text-right">
                        {so.status === "PENDING" ? (
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTransition(so.id, "FULFILLED")}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <PackageCheck className="h-3.5 w-3.5" />
                              )}
                              Fulfill
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTransition(so.id, "CANCELLED")}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Sales Order Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Create Sales Order
                </h2>
                <p className="text-xs text-slate-500">
                  Stock is validated and deducted when the order is fulfilled.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleCreateSo}
              className="p-6 space-y-5 max-h-[80vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Acme Corp"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Customer Email
                  </label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="orders@acme.com"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              {/* Multi-item picker */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Order Line Items *
                  </label>
                  <button
                    type="button"
                    onClick={addLineItem}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Line Item
                  </button>
                </div>

                <div className="space-y-2.5">
                  {lineItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
                    >
                      <div className="col-span-12 sm:col-span-6">
                        <select
                          required
                          value={item.productId}
                          onChange={(e) =>
                            updateLineItem(idx, "productId", e.target.value)
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                        >
                          <option value="">Select product...</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.sku} — {p.name} (Avail: {p.stockQty})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-5 sm:col-span-2">
                        <input
                          type="number"
                          min={1}
                          required
                          placeholder="Qty"
                          value={item.quantity}
                          onChange={(e) =>
                            updateLineItem(idx, "quantity", e.target.value)
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div className="col-span-5 sm:col-span-3">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          required
                          placeholder="Unit Price"
                          value={item.unitPrice}
                          onChange={(e) =>
                            updateLineItem(idx, "unitPrice", e.target.value)
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeLineItem(idx)}
                          disabled={lineItems.length === 1}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                          title="Remove line item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Shipping notes or customer PO reference..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 pt-4">
                <div>
                  <span className="text-xs text-slate-500">Order Total</span>
                  <div className="text-lg font-bold text-slate-900">
                    {formatCurrency(draftTotal)}
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Create Sales Order
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
