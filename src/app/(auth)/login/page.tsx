"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Boxes,
  ShieldCheck,
  Briefcase,
  Package,
  ArrowRight,
  Loader2,
  AlertCircle,
} from "lucide-react";
import type { UserRole } from "@/db/schema";

const DEMO_ROLES: {
  role: UserRole;
  title: string;
  email: string;
  description: string;
  icon: typeof ShieldCheck;
  badgeClass: string;
}[] = [
  {
    role: "ADMIN",
    title: "Administrator",
    email: "admin@stockflow.dev",
    description: "Akses penuh sistem, persetujuan PO, dan log audit",
    icon: ShieldCheck,
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  {
    role: "MANAGER",
    title: "Manajer Pengadaan",
    email: "manager@stockflow.dev",
    description: "Kelola inventaris, pemasok, PO, dan persetujuan",
    icon: Briefcase,
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  {
    role: "STAFF",
    title: "Staf Gudang & Dapur",
    email: "staff@stockflow.dev",
    description: "Terima PO, penuhi pesanan penjualan, sesuaikan stok",
    icon: Package,
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@stockflow.dev");
  const [password, setPassword] = useState("password123");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [switchingRole, setSwitchingRole] = useState<UserRole | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Sign in failed");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoSwitch(role: UserRole) {
    setError(null);
    setSwitchingRole(role);

    try {
      const res = await fetch("/api/auth/demo-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Demo sign-in failed");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSwitchingRole(null);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-4 py-12">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
        {/* Left: Email & Password Sign-In */}
        <div className="p-8 sm:p-10 flex flex-col justify-center">
          <div className="flex items-center gap-2.5 mb-8">
            <div className="h-10 w-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-sm">
              <Boxes className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                StockFlow ERP
              </h1>
              <p className="text-xs text-slate-500">
                Inventory, Procurement &amp; Orders
              </p>
            </div>
          </div>

          <div className="mb-6">
            <h2 className="text-2xl font-semibold text-slate-900">
              Sign in to your account
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Enter your credentials or use a 1-click demo role.
            </p>
          </div>

          {error && (
            <div className="mb-5 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Work Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@stockflow.dev"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading || switchingRole !== null}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  Sign in
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-xs text-slate-400 text-center">
            Kata sandi demo untuk semua akun:{" "}
            <code className="font-mono text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
              password123
            </code>
          </p>
          <p className="mt-3 text-xs text-slate-500 text-center">
            Ingin mencoba dengan kafe/restoran Anda sendiri?{" "}
            <Link
              href="/register"
              className="font-semibold text-indigo-600 hover:text-indigo-700"
            >
              Daftar Workspace Baru
            </Link>
          </p>
        </div>

        {/* Right: 1-Click Demo Role Switcher */}
        <div className="bg-slate-50 border-t md:border-t-0 md:border-l border-slate-200 p-8 sm:p-10 flex flex-col justify-center">
          <div className="mb-5">
            <span className="inline-flex items-center rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 mb-2">
              Instant Demo Access
            </span>
            <h3 className="text-lg font-semibold text-slate-900">
              1-Click Role Switcher
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Explore RBAC permissions across different ERP personas without
              typing credentials.
            </p>
          </div>

          <div className="space-y-3">
            {DEMO_ROLES.map((item) => {
              const Icon = item.icon;
              const isSwitching = switchingRole === item.role;
              return (
                <button
                  key={item.role}
                  type="button"
                  disabled={loading || switchingRole !== null}
                  onClick={() => handleDemoSwitch(item.role)}
                  className="w-full text-left rounded-xl border border-slate-200 bg-white p-4 hover:border-indigo-300 hover:shadow-md transition-all disabled:opacity-60 group cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className={`mt-0.5 p-2 rounded-lg border ${item.badgeClass}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="font-semibold text-sm text-slate-900 group-hover:text-indigo-700 transition-colors">
                          {item.title}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {item.description}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 mt-1">
                          {item.email}
                        </div>
                      </div>
                    </div>
                    <div className="mt-1 text-slate-400 group-hover:text-indigo-600 transition-colors">
                      {isSwitching ? (
                        <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                      ) : (
                        <ArrowRight className="h-4 w-4" />
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
