# StockFlow ERP — Full Project Documentation

Welcome to **StockFlow ERP**, a full-stack **Inventory, Procurement & Order Management Mini-ERP** built with Next.js App Router, TypeScript, Tailwind CSS, PostgreSQL, and Drizzle ORM.

---

## 1. Overview & Business Problem

Growing distribution and retail businesses often outgrow spreadsheets before they are ready for a heavy enterprise ERP. StockFlow ERP solves four common operational problems in one transactional system:

- **Prevents phantom inventory:** Every stock change (receiving a purchase order, fulfilling a sales order, or making a manual adjustment) is recorded in an append-only `stock_movements` ledger.
- **Controls purchasing spend:** Purchase orders follow a strict approval workflow (`DRAFT` → `PENDING_APPROVAL` → `APPROVED` → `RECEIVED` or `CANCELLED`) gated by user roles.
- **Prevents overselling:** Sales orders validate available stock before fulfillment and deduct inventory atomically.
- **Provides full auditability:** Critical actions (approvals, stock adjustments, order transitions, and team changes) are recorded in `audit_logs` with actor, entity, and timestamp details.

---

## 2. Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Framework** | Next.js 15 (App Router) | Full-stack React UI + API Route Handlers |
| **Language** | TypeScript | End-to-end type safety |
| **Styling** | Tailwind CSS v4 | Utility-first UI styling |
| **Database** | PostgreSQL | Relational data storage |
| **ORM & Migrations** | Drizzle ORM & Drizzle Kit | Type-safe queries, schema, and migrations |
| **Charts** | Recharts | Executive dashboard analytics |
| **Authentication** | `jose` (JWT) + `bcryptjs` | Cookie-based sessions (`stockflow_session`) & password hashing |
| **Validation** | Zod | Request and payload validation |

---

## 3. Project Structure

```text
src/
├── app/
│   ├── (auth)/                  # Public authentication pages
│   │   ├── login/               # Sign-in page + 1-Click Demo Role Switcher
│   │   └── register/            # New organization & user registration
│   ├── (dashboard)/             # Protected application pages
│   │   ├── dashboard/           # Executive analytics & KPI overview
│   │   ├── inventory/           # Product catalog, stock levels & adjustments
│   │   ├── suppliers/           # Supplier directory & lead times
│   │   ├── purchase-orders/     # PO creation, approval & receiving (+ [id]/print)
│   │   ├── sales-orders/        # Customer orders & fulfillment
│   │   ├── audit-logs/          # Compliance & activity trail
│   │   └── team/                # User & role management (Admin only)
│   └── api/                     # REST API endpoints
├── components/
│   ├── dashboard-shell.tsx      # Shared sidebar, navigation & layout shell
│   └── dashboard-charts.tsx     # Recharts visualizations
├── db/
│   ├── index.ts                 # PostgreSQL connection & Drizzle instance
│   ├── schema.ts                # Tables, enums, and relations
│   └── seed.ts                  # Demo data seeder
└── lib/
    ├── auth.ts                  # JWT helpers, password hashing & RBAC permissions
    ├── utils.ts                 # Shared formatting & utility helpers
    └── services/
        └── orders.ts            # Order business logic & transactional helpers
```

---

## 4. Database Schema

Defined in `src/db/schema.ts` using Drizzle ORM:

| Table | Purpose |
| :--- | :--- |
| `organizations` | Multi-tenant organizations with `plan` (`FREE`, `PRO`, `ENTERPRISE`) |
| `users` | Organization members with `role` (`ADMIN`, `MANAGER`, `STAFF`) and `password_hash` |
| `categories` | Product categories scoped per organization |
| `products` | SKUs, `stock_qty`, `reorder_point`, `unit_cost`, and `unit_price` |
| `suppliers` | Vendor contacts, email, phone, address, and `lead_time_days` |
| `purchase_orders` | PO header with `status` (`DRAFT`, `PENDING_APPROVAL`, `APPROVED`, `RECEIVED`, `CANCELLED`) |
| `purchase_order_items` | Line items linking `purchase_orders` and `products` |
| `sales_orders` | Customer orders with `status` (`PENDING`, `FULFILLED`, `CANCELLED`) |
| `sales_order_items` | Line items linking `sales_orders` and `products` |
| `stock_movements` | Immutable ledger (`IN_PO`, `OUT_SALE`, `ADJUSTMENT`) |
| `audit_logs` | Compliance trail storing `user_id`, `action`, `entity_type`, `entity_id`, and `details` |

---

## 5. API Endpoints Reference

| Group | Endpoints |
| :--- | :--- |
| **Auth** | `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, `/api/auth/me`, `/api/auth/demo-switch` |
| **Inventory & Categories** | `/api/inventory`, `/api/inventory/[id]`, `/api/inventory/[id]/adjust`, `/api/categories` |
| **Suppliers** | `/api/suppliers`, `/api/suppliers/[id]` |
| **Purchase Orders** | `/api/purchase-orders`, `/api/purchase-orders/[id]` |
| **Sales Orders** | `/api/sales-orders`, `/api/sales-orders/[id]` |
| **CSV Exports** | `/api/export/inventory`, `/api/export/purchase-orders`, `/api/export/sales-orders` |
| **Governance** | `/api/audit-logs`, `/api/team` |

---

## 6. Core Workflows & RBAC

### Role-Based Access Control (RBAC)
Permissions are enforced server-side in `src/lib/auth.ts`:

| Role | Label | Key Capabilities |
| :--- | :--- | :--- |
| **`ADMIN`** | Administrator | Full access, including managing team members and roles (`users:manage`). |
| **`MANAGER`** | Procurement Manager | Manage inventory & suppliers, create/approve/receive POs, manage sales orders, view audit logs. |
| **`STAFF`** | Warehouse Staff | View inventory/suppliers, adjust stock, create/receive POs, create/fulfill sales orders. |

### Purchase Order Lifecycle
`DRAFT` → `PENDING_APPROVAL` → `APPROVED` → `RECEIVED` (or `CANCELLED`). Receiving an approved PO increments product `stock_qty` and writes an `IN_PO` entry to `stock_movements`.

### Sales Order Lifecycle
`PENDING` → `FULFILLED` (validates stock, deducts `stock_qty`, and writes an `OUT_SALE` entry) or `CANCELLED`.

---

## 7. Getting Started & Environment Variables

### Environment Variables (`.env`)
- `DATABASE_URL` — PostgreSQL connection string
- `JWT_SECRET` — Secret key for signing `stockflow_session` JWT cookies

### Setup Steps
1. `npm install`
2. Copy `.env.example` to `.env` and configure `DATABASE_URL` and `JWT_SECRET`
3. `npm run db:push`
4. `npm run db:seed`
5. `npm run dev` (opens at `http://localhost:3000`)

### Demo Accounts
- **Admin:** `admin@stockflow.dev` / `password123`
- **Procurement Manager:** `manager@stockflow.dev` / `password123`
- **Warehouse Staff:** `staff@stockflow.dev` / `password123`
