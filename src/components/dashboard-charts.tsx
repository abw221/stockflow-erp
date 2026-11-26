"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from "recharts";
import { formatCurrency } from "@/lib/utils";

export interface MonthlyMetric {
  month: string;
  procurement: number;
  revenue: number;
}

export interface CategoryInventoryMetric {
  name: string;
  value: number;
  itemCount: number;
}

interface DashboardChartsProps {
  monthlyData: MonthlyMetric[];
  categoryData: CategoryInventoryMetric[];
}

const CATEGORY_COLORS = [
  "#4f46e5", // indigo-600
  "#0ea5e9", // sky-500
  "#10b981", // emerald-500
  "#f59e0b", // amber-500
  "#8b5cf6", // violet-500
  "#ec4899", // pink-500
  "#14b8a6", // teal-500
];

function formatCompactCurrency(value: number): string {
  if (value >= 1_000_000_000) return `Rp${(value / 1_000_000_000).toFixed(1)}M`;
  if (value >= 1_000_000) return `Rp${(value / 1_000_000).toFixed(1)}jt`;
  if (value >= 1_000) return `Rp${(value / 1_000).toFixed(0)}rb`;
  return `Rp${value}`;
}

export function DashboardCharts({
  monthlyData,
  categoryData,
}: DashboardChartsProps) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Monthly Procurement Spend vs. Sales Revenue */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-900">
            Belanja Pengadaan vs. Pendapatan Penjualan
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Total bulanan selama 6 bulan terakhir (tidak termasuk pesanan dibatalkan)
          </p>
        </div>

        {monthlyData.length === 0 ? (
          <div className="flex h-72 items-center justify-center text-sm text-slate-400">
            Belum ada data pesanan bulanan.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyData}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#e2e8f0"
                />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={{ stroke: "#e2e8f0" }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={formatCompactCurrency}
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  formatter={(value) =>
                    formatCurrency(
                      Array.isArray(value) ? Number(value[0]) : Number(value)
                    )
                  }
                  contentStyle={{
                    borderRadius: "0.75rem",
                    borderColor: "#e2e8f0",
                    boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                    fontSize: "0.75rem",
                  }}
                />
                <Legend
                  wrapperStyle={{ fontSize: "0.75rem", paddingTop: "8px" }}
                />
                <Bar
                  dataKey="procurement"
                  name="Belanja Pengadaan"
                  fill="#4f46e5"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                />
                <Bar
                  dataKey="revenue"
                  name="Pendapatan Penjualan"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Inventory Value by Category */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-900">
            Nilai Inventaris per Kategori
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Valuasi stok saat ini berdasarkan harga beli di setiap kategori
          </p>
        </div>

        {categoryData.length === 0 ? (
          <div className="flex h-72 items-center justify-center text-sm text-slate-400">
            Belum ada data valuasi inventaris.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryData}
                layout="vertical"
                margin={{ top: 8, right: 20, left: 8, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                  stroke="#e2e8f0"
                />
                <XAxis
                  type="number"
                  tickFormatter={formatCompactCurrency}
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  axisLine={{ stroke: "#e2e8f0" }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fontSize: 12, fill: "#334155" }}
                  axisLine={false}
                  tickLine={false}
                  width={115}
                />
                <Tooltip
                  formatter={(value) => [
                    formatCurrency(
                      Array.isArray(value) ? Number(value[0]) : Number(value)
                    ),
                    "Nilai Inventaris",
                  ]}
                  contentStyle={{
                    borderRadius: "0.75rem",
                    borderColor: "#e2e8f0",
                    boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                    fontSize: "0.75rem",
                  }}
                />
                <Bar
                  dataKey="value"
                  name="Nilai Inventaris"
                  radius={[0, 4, 4, 0]}
                  maxBarSize={28}
                >
                  {categoryData.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
