# StockFlow ERP — Multi-Tenant SaaS Kafe & Restoran

**StockFlow ERP** adalah aplikasi **Multi-Tenant SaaS Mini-ERP** berbasis web yang dirancang khusus untuk operasional **Kafe & Restoran** di Indonesia (menggunakan **Bahasa Indonesia** dan mata uang **Rupiah / IDR**).

Dibangun menggunakan **Next.js 15 (App Router, TypeScript)**, **Tailwind CSS v4**, **PostgreSQL (Supabase)**, **Drizzle ORM**, dan **Recharts**, aplikasi ini mendemonstrasikan arsitektur bisnis nyata: isolasi data antar-workspace (*multi-tenancy*), kontrol akses berbasis peran (**RBAC**), alur persetujuan **Purchase Order (PO)**, pemenuhan **Sales / Catering Order (SO)** dengan validasi stok atomik, serta **Audit Log** yang tidak dapat diubah.

---

## Fitur Utama

- **Multi-Tenant SaaS & Workspace Mandiri (`/register`, `/team`):**
  - Setiap kafe/restoran memiliki workspace terisolasi (`organizations`) dengan paket langganan (`FREE`, `PRO`, `ENTERPRISE`).
  - Pendaftaran workspace baru secara mandiri di `/register` (otomatis membuat akun `ADMIN` dan 5 kategori awal F&B).
  - Manajemen anggota tim (`ADMIN`, `MANAGER`, `STAFF`) di `/team`.
- **Otentikasi & Demo Role Switcher (`/login`):**
  - Login menggunakan `bcryptjs` + JWT cookie (`HttpOnly`, `HS256` via `jose`).
  - **Pengalih Peran Demo 1-Klik** untuk menguji perbedaan hak akses secara instan.
- **Inventaris & Buku Besar Pergerakan Stok (`/inventory`):**
  - Pelacakan SKU bahan baku kafe/restoran, batas pesan ulang (*reorder point*), penyesuaian stok manual, dan riwayat pergerakan stok (`IN_PO`, `OUT_SALE`, `ADJUSTMENT`).
- **Pemasok & Pesanan Pembelian (`/suppliers`, `/purchase-orders`, `/purchase-orders/[id]/print`):**
  - State machine PO: `DRAFT` → `PENDING_APPROVAL` → `APPROVED` → `RECEIVED` / `CANCELLED`.
  - Penerimaan barang (`RECEIVED`) otomatis menambah stok dan mencatat pergerakan stok dalam satu transaksi database.
  - Halaman **Cetak PO** siap PDF.
- **Pesanan Penjualan / Katering (`/sales-orders`):**
  - Pemenuhan pesanan (`FULFILLED`) memvalidasi ketersediaan stok seluruh item secara atomik (mengembalikan HTTP `409 Conflict` jika stok kurang).
- **Dasbor Eksekutif, Ekspor CSV & Log Audit (`/dashboard`, `/audit-logs`):**
  - Grafik **Recharts** untuk Belanja Pengadaan vs. Pendapatan Penjualan dan Nilai Inventaris per Kategori.
  - Ekspor CSV untuk Inventaris, PO, dan Pesanan Penjualan (`/api/export/*`).

---

## Matriks Hak Akses (RBAC)

| Fitur / Aksi | Administrator (`ADMIN`) | Manajer Pengadaan (`MANAGER`) | Staf Gudang & Dapur (`STAFF`) |
| :--- | :---: | :---: | :---: |
| Dasbor Eksekutif & Ekspor CSV | ✅ | ✅ | ✅ |
| Lihat & Cari Inventaris / Pemasok | ✅ | ✅ | ✅ |
| Tambah / Edit Produk & Pemasok | ✅ | ✅ | ❌ |
| Penyesuaian Stok Manual | ✅ | ✅ | ❌ |
| Buat & Ajukan Purchase Order | ✅ | ✅ | ✅ |
| Setujui Purchase Order (`APPROVED`) | ✅ | ✅ | ❌ |
| Terima Barang PO (`RECEIVED`) | ✅ | ✅ | ✅ |
| Buat & Penuhi Sales Order (`FULFILLED`) | ✅ | ✅ | ✅ |
| Lihat Log Audit (`/audit-logs`) | ✅ | ✅ | ❌ |
| Kelola Tim & Workspace (`/team`) | ✅ | ❌ | ❌ |

---

## Skema Database (Multi-Tenant ERD)

```mermaid
erDiagram
    organizations ||--o{ users : memiliki
    organizations ||--o{ categories : memiliki
    organizations ||--o{ products : memiliki
    organizations ||--o{ suppliers : memiliki
    organizations ||--o{ purchase_orders : memiliki
    organizations ||--o{ sales_orders : memiliki
    organizations ||--o{ stock_movements : memiliki
    organizations ||--o{ audit_logs : memiliki

    categories ||--o{ products : mengelompokkan
    suppliers ||--o{ purchase_orders : memasok
    purchase_orders ||--o{ purchase_order_items : berisi
    products ||--o{ purchase_order_items : dipesan
    sales_orders ||--o{ sales_order_items : berisi
    products ||--o{ sales_order_items : dijual
    products ||--o{ stock_movements : mencatat
    users ||--o{ audit_logs : melakukan
```

---

## Akun Demo (Seeded Tenants)

Kata sandi untuk semua akun demo: **`password123`**

1. **Tenant 1 — Kopi Senopati Roastery (`PRO`)**
   - `admin@stockflow.dev` (`ADMIN` — Budi Santoso)
   - `manager@stockflow.dev` (`MANAGER` — Siti Rahmawati)
   - `staff@stockflow.dev` (`STAFF` — Andi Pratama)
2. **Tenant 2 — Warung Bistro Kemang (`FREE`)**
   - `owner@bistrokemang.dev` (`ADMIN` — Dewi Anggraini)

---

## Menjalankan Secara Lokal

1. Salin `.env.example` menjadi `.env` dan isi `DATABASE_URL` (PostgreSQL / Supabase) serta `JWT_SECRET`.
2. Instal dependensi, dorong skema, dan isi data demo:
   ```powershell
   npm install
   npx drizzle-kit push --force
   npx tsx src/db/seed.ts
   npm run dev
   ```
3. Buka `http://localhost:3000`.
