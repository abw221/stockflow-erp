"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Boxes, Loader2, Printer, AlertCircle } from "lucide-react";
import type { PurchaseOrderStatus } from "@/db/schema";
import { formatCurrency, formatDate } from "@/lib/utils";

interface PrintablePo {
  id: number;
  poNumber: string;
  status: PurchaseOrderStatus;
  totalAmount: string;
  notes: string | null;
  expectedDate: string | null;
  receivedAt: string | null;
  createdAt: string;
  supplier: {
    id: number;
    name: string;
    contactName: string;
    email: string;
    phone: string | null;
    address: string | null;
  };
  createdBy: {
    id: number;
    name: string;
    email: string;
    role: string;
  };
  approvedBy: {
    id: number;
    name: string;
    email: string;
    role: string;
  } | null;
  items: Array<{
    id: number;
    quantity: number;
    unitCost: string;
    receivedQty: number;
    product: {
      id: number;
      sku: string;
      name: string;
      description: string | null;
    };
  }>;
}

export default function PurchaseOrderPrintPage() {
  const params = useParams<{ id: string }>();
  const [po, setPo] = useState<PrintablePo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/purchase-orders/${params.id}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load purchase order");
        }
        setPo(data.purchaseOrder);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load purchase order");
      } finally {
        setLoading(false);
      }
    }
    if (params.id) {
      load();
    }
  }, [params.id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-slate-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
        <span className="text-sm">Preparing printable Purchase Order...</span>
      </div>
    );
  }

  if (error || !po) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
        <h2 className="text-lg font-semibold text-slate-900">
          {error || "Purchase order not found"}
        </h2>
        <Link
          href="/purchase-orders"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Purchase Orders
        </Link>
      </div>
    );
  }

  const subtotal = po.items.reduce(
    (sum, item) => sum + item.quantity * parseFloat(item.unitCost),
    0
  );

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Screen-only toolbar */}
      <div className="flex items-center justify-between gap-4 print:hidden">
        <Link
          href="/purchase-orders"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Purchase Orders
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 cursor-pointer"
        >
          <Printer className="h-4 w-4" />
          Print / Save as PDF
        </button>
      </div>

      {/* Printable Document Sheet */}
      <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 shadow-sm print:rounded-none print:border-0 print:shadow-none print:p-0">
        {/* Company Header & PO Metadata */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-6 border-b border-slate-200 pb-6">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-xl bg-indigo-600 flex items-center justify-center text-white print:bg-slate-900">
              <Boxes className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                StockFlow ERP
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Inventory &amp; Supply Chain Operations
              </p>
              <p className="text-xs text-slate-500">
                100 Commerce Way, Suite 400, Austin, TX 78701
              </p>
              <p className="text-xs text-slate-500">procurement@stockflow.erp</p>
            </div>
          </div>

          <div className="sm:text-right">
            <div className="text-xs font-semibold uppercase tracking-widest text-indigo-600 print:text-slate-600">
              Purchase Order
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-0.5">
              {po.poNumber}
            </div>
            <div className="mt-2 inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
              Status: {po.status.replace("_", " ")}
            </div>
          </div>
        </div>

        {/* Supplier & Order Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-b border-slate-200 text-sm">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Vendor / Supplier
            </div>
            <div className="font-semibold text-slate-900">{po.supplier.name}</div>
            <div className="text-slate-600">Attn: {po.supplier.contactName}</div>
            <div className="text-slate-600">{po.supplier.email}</div>
            {po.supplier.phone && (
              <div className="text-slate-600">{po.supplier.phone}</div>
            )}
            {po.supplier.address && (
              <div className="text-slate-600 mt-1">{po.supplier.address}</div>
            )}
          </div>

          <div className="sm:text-right space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Order Information
            </div>
            <div className="text-slate-600">
              <span className="font-medium text-slate-800">Order Date:</span>{" "}
              {formatDate(po.createdAt)}
            </div>
            <div className="text-slate-600">
              <span className="font-medium text-slate-800">Expected Delivery:</span>{" "}
              {formatDate(po.expectedDate)}
            </div>
            {po.receivedAt && (
              <div className="text-slate-600">
                <span className="font-medium text-slate-800">Received Date:</span>{" "}
                {formatDate(po.receivedAt)}
              </div>
            )}
            <div className="text-slate-600">
              <span className="font-medium text-slate-800">Prepared By:</span>{" "}
              {po.createdBy.name}
            </div>
          </div>
        </div>

        {/* Itemized Table */}
        <div className="py-6">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b-2 border-slate-200 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-4">SKU</th>
                <th className="py-2.5 pr-4">Item Description</th>
                <th className="py-2.5 px-3 text-right">Qty Ordered</th>
                <th className="py-2.5 px-3 text-right">Unit Cost</th>
                <th className="py-2.5 pl-3 text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {po.items.map((item) => {
                const lineTotal = item.quantity * parseFloat(item.unitCost);
                return (
                  <tr key={item.id}>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                      {item.product.sku}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">
                        {item.product.name}
                      </div>
                      {item.product.description && (
                        <div className="text-xs text-slate-500">
                          {item.product.description}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-800">
                      {item.quantity}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-800">
                      {formatCurrency(item.unitCost)}
                    </td>
                    <td className="py-3 pl-3 text-right font-semibold text-slate-900">
                      {formatCurrency(lineTotal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="flex justify-end border-t border-slate-200 pt-4">
          <div className="w-full max-w-xs space-y-2 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Shipping &amp; Tax</span>
              <span>$0.00</span>
            </div>
            <div className="flex justify-between border-t border-slate-300 pt-2 text-base font-bold text-slate-900">
              <span>Total Amount</span>
              <span>{formatCurrency(po.totalAmount)}</span>
            </div>
          </div>
        </div>

        {/* Notes */}
        {po.notes && (
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
            <div className="font-semibold text-slate-800 mb-1">
              Notes &amp; Instructions
            </div>
            <p>{po.notes}</p>
          </div>
        )}

        {/* Approval Signature Block */}
        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-8 border-t border-slate-200 pt-8 text-xs text-slate-600">
          <div>
            <div className="font-semibold uppercase tracking-wider text-slate-400 mb-6">
              Prepared By
            </div>
            <div className="border-b border-slate-400 pb-1 font-medium text-slate-900">
              {po.createdBy.name}
            </div>
            <div className="mt-1 text-slate-500">
              Date: {formatDate(po.createdAt)}
            </div>
          </div>

          <div>
            <div className="font-semibold uppercase tracking-wider text-slate-400 mb-6">
              Authorized Approval
            </div>
            <div className="border-b border-slate-400 pb-1 font-medium text-slate-900">
              {po.approvedBy ? po.approvedBy.name : "Pending Authorization"}
            </div>
            <div className="mt-1 text-slate-500">
              {po.approvedBy
                ? `Approved (${po.approvedBy.role})`
                : "Signature & Date"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
