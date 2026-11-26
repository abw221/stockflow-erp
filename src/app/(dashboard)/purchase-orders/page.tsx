"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ClipboardList,
  Plus,
  Download,
  Printer,
  CheckCircle2,
  Send,
  PackageCheck,
  XCircle,
  Loader2,
  Trash2,
  AlertCircle,
  Search,
  ChevronDown,
  ChevronUp,
  Lock,
  X,
} from "lucide-react";
import type { PurchaseOrderStatus, UserRole } from "@/db/schema";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

interface ProductOption {
  id: number;
  sku: string;
  name: string;
  stockQty: number;
  unitCost: string;
  unitPrice: string;
}

interface SupplierOption {
  id: number;
  name: string;
  contactName: string;
  email: string;
}

interface PurchaseOrderRecord {
  id: number;
  poNumber: string;
  supplierId: number;
  status: PurchaseOrderStatus;
  totalAmount: string;
  notes: string | null;
  expectedDate: string | null;
  receivedAt: string | null;
  createdAt: string;
  supplier: SupplierOption;
  createdBy: { id: number; name: string; email: string; role: UserRole };
  approvedBy: { id: number; name: string; email: string; role: UserRole } | null;
  items: Array<{
    id: number;
    productId: number;
    quantity: number;
    unitCost: string;
    receivedQty: number;
    product: ProductOption;
  }>;
}

const STATUS_META: Record<
  PurchaseOrderStatus,
  { label: string; badgeClass: string }
> = {
  DRAFT: {
    label: "Draft",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  PENDING_APPROVAL: {
    label: "Pending Approval",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  APPROVED: {
    label: "Approved",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  RECEIVED: {
    label: "Received",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  CANCELLED: {
    label: "Cancelled",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
  },
};

const FILTER_TABS: Array<{ key: "ALL" | PurchaseOrderStatus; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "DRAFT", label: "Draft" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "APPROVED", label: "Approved" },
  { key: "RECEIVED", label: "Received" },
  { key: "CANCELLED", label: "Cancelled" },
];

interface DraftLineItem {
  productId: string;
  quantity: string;
  unitCost: string;
}

export default function PurchaseOrdersPage() {
  const [orders, setOrders] = useState<PurchaseOrderRecord[]>([]);
  const [userRole, setUserRole] = useState<UserRole>("STAFF");
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"ALL" | PurchaseOrderStatus>("ALL");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Create Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [notes, setNotes] = useState("");
  const [lineItems, setLineItems] = useState<DraftLineItem[]>([
    { productId: "", quantity: "1", unitCost: "" },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/purchase-orders", { cache: "no-store" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to load purchase orders");
      }
      const data = await res.json();
      setOrders(data.purchaseOrders ?? []);
      if (data.user?.role) {
        setUserRole(data.user.role);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load purchase orders");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function ensureModalOptions() {
    if (optionsLoaded) return;
    try {
      const [supRes, prodRes] = await Promise.all([
        fetch("/api/suppliers", { cache: "no-store" }),
        fetch("/api/inventory", { cache: "no-store" }),
      ]);
      if (supRes.ok) {
        const supData = await supRes.json();
        const list = Array.isArray(supData)
          ? supData
          : supData.suppliers ?? supData.data ?? [];
        setSuppliers(list);
      }
      if (prodRes.ok) {
        const prodData = await prodRes.json();
        const list = Array.isArray(prodData)
          ? prodData
          : prodData.products ?? prodData.data ?? [];
        setProducts(list);
      }
      setOptionsLoaded(true);
    } catch {
      // ignore; user will see empty dropdowns
    }
  }

  function openCreateModal() {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSupplierId("");
    setExpectedDate("");
    setNotes("");
    setLineItems([{ productId: "", quantity: "1", unitCost: "" }]);
    setModalOpen(true);
    ensureModalOptions();
  }

  function updateLineItem(index: number, field: keyof DraftLineItem, value: string) {
    setLineItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const next = { ...item, [field]: value };
        if (field === "productId") {
          const prod = products.find((p) => String(p.id) === value);
          if (prod) {
            next.unitCost = String(prod.unitCost);
          }
        }
        return next;
      })
    );
  }

  function addLineItem() {
    setLineItems((prev) => [...prev, { productId: "", quantity: "1", unitCost: "" }]);
  }

  function removeLineItem(index: number) {
    setLineItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  }

  const draftTotal = useMemo(() => {
    return lineItems.reduce((sum, item) => {
      const qty = parseInt(item.quantity, 10) || 0;
      const cost = parseFloat(item.unitCost) || 0;
      return sum + qty * cost;
    }, 0);
  }, [lineItems]);

  async function handleCreatePo(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!supplierId) {
      setErrorMsg("Please select a supplier.");
      return;
    }

    const parsedItems = lineItems
      .filter((i) => i.productId)
      .map((i) => ({
        productId: Number(i.productId),
        quantity: parseInt(i.quantity, 10),
        unitCost: parseFloat(i.unitCost),
      }));

    if (parsedItems.length === 0) {
      setErrorMsg("Please add at least one product line item.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/purchase-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId: Number(supplierId),
          expectedDate: expectedDate || null,
          notes: notes.trim() || null,
          items: parsedItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create purchase order");
      }
      setModalOpen(false);
      setSuccessMsg(`Created Purchase Order ${data.purchaseOrder?.poNumber ?? ""}`);
      await loadOrders();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create purchase order");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTransition(poId: number, targetStatus: PurchaseOrderStatus) {
    setErrorMsg(null);
    setSuccessMsg(null);
    setActionLoadingId(poId);
    try {
      const res = await fetch(`/api/purchase-orders/${poId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: targetStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update purchase order status");
      }
      setSuccessMsg(
        `Purchase Order ${data.purchaseOrder?.poNumber ?? ""} updated to ${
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
    return orders.filter((po) => {
      if (statusFilter !== "ALL" && po.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchPo = po.poNumber.toLowerCase().includes(q);
        const matchSup = po.supplier?.name.toLowerCase().includes(q);
        if (!matchPo && !matchSup) return false;
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  const canApprove = userRole === "ADMIN" || userRole === "MANAGER";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2.5">
            <ClipboardList className="h-6 w-6 text-indigo-600" />
            Purchase Orders
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage supplier procurement from draft through approval and warehouse receiving.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/export/purchase-orders"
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
            Create PO
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {errorMsg && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-500 hover:text-rose-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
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
            placeholder="Search PO # or supplier..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-500 gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            <span className="text-sm">Loading purchase orders...</span>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-16 text-center">
            <ClipboardList className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-sm font-semibold text-slate-900">
              No purchase orders found
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Create a new purchase order to restock inventory from a supplier.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">PO Number</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((po) => {
                  const meta = STATUS_META[po.status];
                  const isBusy = actionLoadingId === po.id;
                  const isExpanded = expandedId === po.id;

                  return (
                    <tr key={po.id} className="group hover:bg-slate-50/60">
                      <td className="px-4 py-3.5 align-top">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId(isExpanded ? null : po.id)
                          }
                          className="inline-flex items-center gap-1.5 font-semibold text-slate-900 hover:text-indigo-600 cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-slate-400" />
                          )}
                          <span>{po.poNumber}</span>
                        </button>
                        {isExpanded && (
                          <div className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                            <div className="font-semibold text-slate-700">
                              Line Items
                            </div>
                            {po.items.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-4 text-slate-600"
                              >
                                <span>
                                  {item.product?.name ?? `Product #${item.productId}`}{" "}
                                  <span className="text-slate-400">
                                    ({item.product?.sku})
                                  </span>
                                </span>
                                <span className="font-medium text-slate-800 whitespace-nowrap">
                                  {item.quantity} × {formatCurrency(item.unitCost)}
                                </span>
                              </div>
                            ))}
                            {po.notes && (
                              <div className="pt-1.5 border-t border-slate-200 text-slate-500">
                                Notes: {po.notes}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-medium text-slate-900">
                          {po.supplier?.name ?? "—"}
                        </div>
                        <div className="text-xs text-slate-500">
                          {po.supplier?.contactName}
                        </div>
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
                        {po.items.length} item{po.items.length === 1 ? "" : "s"}
                      </td>
                      <td className="px-4 py-3.5 align-top text-right font-semibold text-slate-900">
                        {formatCurrency(po.totalAmount)}
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-slate-500">
                        <div>{formatDate(po.createdAt)}</div>
                        <div className="text-slate-400">by {po.createdBy?.name}</div>
                      </td>
                      <td className="px-4 py-3.5 align-top text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {po.status === "DRAFT" && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleTransition(po.id, "PENDING_APPROVAL")
                                }
                                className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Send className="h-3.5 w-3.5" />
                                )}
                                Submit
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleTransition(po.id, "CANCELLED")}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Cancel
                              </button>
                            </>
                          )}

                          {po.status === "PENDING_APPROVAL" && (
                            <>
                              {canApprove ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleTransition(po.id, "APPROVED")}
                                  className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  )}
                                  Approve
                                </button>
                              ) : (
                                <span
                                  title="Requires Manager or Admin role"
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-400"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                  Manager Approval
                                </span>
                              )}
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleTransition(po.id, "CANCELLED")}
                                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Cancel
                              </button>
                            </>
                          )}

                          {po.status === "APPROVED" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTransition(po.id, "RECEIVED")}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <PackageCheck className="h-3.5 w-3.5" />
                              )}
                              Receive Stock
                            </button>
                          )}

                          <Link
                            href={`/purchase-orders/${po.id}/print`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Printer className="h-3.5 w-3.5 text-slate-500" />
                            Print / PDF
                          </Link>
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

      {/* Create PO Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Create Purchase Order
                </h2>
                <p className="text-xs text-slate-500">
                  New orders start in Draft status and can be submitted for approval.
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

            <form onSubmit={handleCreatePo} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Supplier *
                  </label>
                  <select
                    required
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="">Select a supplier...</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Expected Delivery Date
                  </label>
                  <input
                    type="date"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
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
                              {p.sku} — {p.name} (Stock: {p.stockQty})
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
                          placeholder="Unit Cost"
                          value={item.unitCost}
                          onChange={(e) =>
                            updateLineItem(idx, "unitCost", e.target.value)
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
                  placeholder="Delivery instructions or internal reference..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 pt-4">
                <div>
                  <span className="text-xs text-slate-500">Estimated Total</span>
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
                    Create Draft PO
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
