"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Boxes,
  LayoutDashboard,
  Package,
  Truck,
  ClipboardList,
  ShoppingCart,
  ShieldAlert,
  LogOut,
  ChevronDown,
  Loader2,
  Menu,
  X,
  Users,
} from "lucide-react";
import type { UserRole } from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dasbor", icon: LayoutDashboard },
  { href: "/inventory", label: "Inventaris", icon: Package },
  { href: "/suppliers", label: "Pemasok", icon: Truck },
  { href: "/purchase-orders", label: "Pesanan Pembelian", icon: ClipboardList },
  { href: "/sales-orders", label: "Pesanan Penjualan", icon: ShoppingCart },
  { href: "/audit-logs", label: "Log Audit", icon: ShieldAlert },
  { href: "/team", label: "Tim & Workspace", icon: Users },
];

const ROLE_META: Record<
  UserRole,
  { label: string; badgeClass: string }
> = {
  ADMIN: {
    label: "Administrator",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  MANAGER: {
    label: "Manajer Pengadaan",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  STAFF: {
    label: "Staf Gudang & Dapur",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
};

export function DashboardShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [switchingRole, setSwitchingRole] = useState<UserRole | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const roleMeta = ROLE_META[user.role];

  async function handleRoleSwitch(targetRole: UserRole) {
    if (targetRole === user.role) {
      setSwitcherOpen(false);
      return;
    }
    setSwitchingRole(targetRole);
    try {
      const res = await fetch("/api/auth/demo-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: targetRole }),
      });
      if (res.ok) {
        setSwitcherOpen(false);
        router.refresh();
      }
    } finally {
      setSwitchingRole(null);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-200">
      {/* Brand */}
      <div className="flex h-16 items-center gap-3 px-6 border-b border-slate-800">
        <div className="h-9 w-9 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-sm">
          <Boxes className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="font-bold text-white tracking-tight leading-none truncate">
            {user.organizationName}
          </div>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="text-[11px] text-slate-400">StockFlow ERP</span>
            <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-bold text-indigo-300">
              {user.organizationPlan}
            </span>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href));

          // Hide Audit Logs for STAFF, and Team & Workspace for non-ADMIN
          if (item.href === "/audit-logs" && user.role === "STAFF") {
            return null;
          }
          if (item.href === "/team" && user.role !== "ADMIN") {
            return null;
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* User Footer */}
      <div className="border-t border-slate-800 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-white">
              {user.name}
            </div>
            <div className="truncate text-xs text-slate-400">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title="Sign out"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            {loggingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative flex w-64 max-w-xs flex-1 flex-col">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-400 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-xs px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-sm font-medium text-slate-500 hidden sm:block">
              Konsol Operasional StockFlow
            </div>
          </div>

          {/* Role Badge & Quick Demo Switcher */}
          <div className="relative flex items-center gap-3">
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold",
                roleMeta.badgeClass
              )}
            >
              {roleMeta.label}
            </span>

            <div className="relative">
              <button
                type="button"
                onClick={() => setSwitcherOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <span>Ganti Peran</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {switcherOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setSwitcherOpen(false)}
                  />
                  <div className="absolute right-0 z-20 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                    <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Pengalih Peran Demo
                    </div>
                    {(["ADMIN", "MANAGER", "STAFF"] as UserRole[]).map((role) => {
                      const active = role === user.role;
                      const isSwitching = switchingRole === role;
                      return (
                        <button
                          key={role}
                          type="button"
                          disabled={switchingRole !== null}
                          onClick={() => handleRoleSwitch(role)}
                          className={cn(
                            "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer",
                            active
                              ? "bg-indigo-50 text-indigo-700"
                              : "text-slate-700 hover:bg-slate-50"
                          )}
                        >
                          <span>{ROLE_META[role].label}</span>
                          {isSwitching ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                          ) : active ? (
                            <span className="h-2 w-2 rounded-full bg-indigo-600" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
