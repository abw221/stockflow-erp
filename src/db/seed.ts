import "dotenv/config";
import bcrypt from "bcryptjs";
import { db, pool } from "./index";
import {
  organizations,
  users,
  categories,
  products,
  suppliers,
  purchaseOrders,
  purchaseOrderItems,
  salesOrders,
  salesOrderItems,
  stockMovements,
  auditLogs,
} from "./schema";

async function seed() {
  console.log("Mengisi database StockFlow ERP (Multi-Tenant SaaS Kafe & Restoran)...");

  // Hapus data lama sesuai urutan dependensi
  await db.delete(auditLogs);
  await db.delete(stockMovements);
  await db.delete(salesOrderItems);
  await db.delete(salesOrders);
  await db.delete(purchaseOrderItems);
  await db.delete(purchaseOrders);
  await db.delete(products);
  await db.delete(categories);
  await db.delete(suppliers);
  await db.delete(users);
  await db.delete(organizations);

  // 0. Organisasi / Tenant
  const [org1, org2] = await db
    .insert(organizations)
    .values([
      {
        name: "Kopi Senopati Roastery",
        slug: "kopi-senopati",
        plan: "PRO",
      },
      {
        name: "Warung Bistro Kemang",
        slug: "bistro-kemang",
        plan: "FREE",
      },
    ])
    .returning();

  // 1. Pengguna Demo (Tenant 1: Kopi Senopati Roastery)
  const passwordHash = await bcrypt.hash("password123", 10);
  const [adminUser, managerUser, staffUser] = await db
    .insert(users)
    .values([
      {
        organizationId: org1.id,
        name: "Budi Santoso",
        email: "admin@stockflow.dev",
        passwordHash,
        role: "ADMIN",
      },
      {
        organizationId: org1.id,
        name: "Siti Rahmawati",
        email: "manager@stockflow.dev",
        passwordHash,
        role: "MANAGER",
      },
      {
        organizationId: org1.id,
        name: "Andi Pratama",
        email: "staff@stockflow.dev",
        passwordHash,
        role: "STAFF",
      },
    ])
    .returning();

  // Tenant 2: Warung Bistro Kemang
  await db.insert(users).values({
    organizationId: org2.id,
    name: "Dewi Anggraini",
    email: "owner@bistrokemang.dev",
    passwordHash,
    role: "ADMIN",
  });

  const [bistroCat] = await db
    .insert(categories)
    .values({
      organizationId: org2.id,
      name: "Bahan Dapur Bistro",
      description: "Bahan makanan dan minuman Warung Bistro Kemang",
    })
    .returning();

  await db.insert(products).values([
    {
      organizationId: org2.id,
      sku: "BST-101",
      name: "Biji Kopi House Blend Kemang (1 kg)",
      description: "Campuran kopi untuk menu harian bistro",
      categoryId: bistroCat.id,
      stockQty: 12,
      reorderPoint: 5,
      unitCost: "160000.00",
      unitPrice: "260000.00",
    },
    {
      organizationId: org2.id,
      sku: "BST-102",
      name: "Minyak Zaitun Extra Virgin (5L)",
      description: "Minyak zaitun untuk salad dan pasta",
      categoryId: bistroCat.id,
      stockQty: 3,
      reorderPoint: 4,
      unitCost: "480000.00",
      unitPrice: "650000.00",
    },
  ]);

  // 2. Kategori (Tenant 1)
  const insertedCategories = await db
    .insert(categories)
    .values([
      {
        organizationId: org1.id,
        name: "Biji Kopi & Teh",
        description: "Biji espresso single-origin, filter roast, dan bubuk matcha",
      },
      {
        organizationId: org1.id,
        name: "Susu & Dairy",
        description: "Susu segar barista, susu oat, dan krimer",
      },
      {
        organizationId: org1.id,
        name: "Sirup & Perasa",
        description: "Sirup vanila, karamel, dan gula aren cair",
      },
      {
        organizationId: org1.id,
        name: "Bahan Roti & Dapur",
        description: "Croissant beku, roti sourdough, mentega, dan alpukat",
      },
      {
        organizationId: org1.id,
        name: "Gelas & Kemasan Takeaway",
        description: "Gelas kopi panas/dingin, tutup gelas, dan kantong pastry",
      },
    ])
    .returning();

  const catMap = Object.fromEntries(insertedCategories.map((c) => [c.name, c.id]));

  // 3. Produk (Tenant 1: 14 item, termasuk 4 item stok menipis)
  const insertedProducts = await db
    .insert(products)
    .values([
      {
        organizationId: org1.id,
        sku: "COF-1001",
        name: "House Espresso Blend (Kemasan 2 kg)",
        description: "Campuran Arabika & Robusta sangrai medium-dark dengan aroma cokelat",
        categoryId: catMap["Biji Kopi & Teh"],
        stockQty: 28,
        reorderPoint: 10,
        unitCost: "280000.00",
        unitPrice: "450000.00",
      },
      {
        organizationId: org1.id,
        sku: "COF-1002",
        name: "Kopi Single-Origin Gayo (Kemasan 1 kg)",
        description: "Biji kopi Arabika Aceh Gayo proses washed untuk seduh manual",
        categoryId: catMap["Biji Kopi & Teh"],
        stockQty: 6,
        reorderPoint: 15,
        unitCost: "185000.00",
        unitPrice: "295000.00",
      },
      {
        organizationId: org1.id,
        sku: "COF-1003",
        name: "Bubuk Matcha Ceremonial (Kaleng 500g)",
        description: "Bubuk matcha murni panen pertama untuk latte dan dessert",
        categoryId: catMap["Biji Kopi & Teh"],
        stockQty: 18,
        reorderPoint: 8,
        unitCost: "320000.00",
        unitPrice: "490000.00",
      },
      {
        organizationId: org1.id,
        sku: "DRY-2001",
        name: "Susu Oat Barista (Karton 12 x 1L)",
        description: "Susu oat khusus barista dengan tekstur micro-foam lembut",
        categoryId: catMap["Susu & Dairy"],
        stockQty: 9,
        reorderPoint: 20,
        unitCost: "390000.00",
        unitPrice: "540000.00",
      },
      {
        organizationId: org1.id,
        sku: "DRY-2002",
        name: "Susu Segar Full Cream (Karton 12 x 1L)",
        description: "Susu sapi pasteurisasi untuk minuman panas & bahan dapur",
        categoryId: catMap["Susu & Dairy"],
        stockQty: 24,
        reorderPoint: 12,
        unitCost: "240000.00",
        unitPrice: "348000.00",
      },
      {
        organizationId: org1.id,
        sku: "SYR-3001",
        name: "Sirup Vanila Madagaskar (Karton 6 x 750ml)",
        description: "Sirup perasa vanila murni untuk kopi susu dan minuman dingin",
        categoryId: catMap["Sirup & Perasa"],
        stockQty: 14,
        reorderPoint: 6,
        unitCost: "450000.00",
        unitPrice: "660000.00",
      },
      {
        organizationId: org1.id,
        sku: "SYR-3002",
        name: "Saus Karamel Asin (Jerigen 2L)",
        description: "Saus karamel kental untuk topping frappe dan waffle",
        categoryId: catMap["Sirup & Perasa"],
        stockQty: 5,
        reorderPoint: 12,
        unitCost: "165000.00",
        unitPrice: "260000.00",
      },
      {
        organizationId: org1.id,
        sku: "BKR-4001",
        name: "Croissant Mentega Beku (Karton 48 pcs)",
        description: "Adonan croissant mentega Prancis siap panggang",
        categoryId: catMap["Bahan Roti & Dapur"],
        stockQty: 22,
        reorderPoint: 10,
        unitCost: "420000.00",
        unitPrice: "680000.00",
      },
      {
        organizationId: org1.id,
        sku: "BKR-4002",
        name: "Roti Sourdough Artisan (Karton 12 Loaf)",
        description: "Roti sourdough fermentasi alami untuk menu toast & sandwich",
        categoryId: catMap["Bahan Roti & Dapur"],
        stockQty: 16,
        reorderPoint: 8,
        unitCost: "310000.00",
        unitPrice: "480000.00",
      },
      {
        organizationId: org1.id,
        sku: "BKR-4003",
        name: "Alpukat Mentega Pilihan (Karton 10 kg)",
        description: "Alpukat matang merata untuk avocado toast dan jus",
        categoryId: catMap["Bahan Roti & Dapur"],
        stockQty: 4,
        reorderPoint: 10,
        unitCost: "350000.00",
        unitPrice: "520000.00",
      },
      {
        organizationId: org1.id,
        sku: "BKR-4004",
        name: "Mentega Unsalted Eropa (Blok 5 kg)",
        description: "Mentega 84% butterfat untuk pastry dan masakan dapur",
        categoryId: catMap["Bahan Roti & Dapur"],
        stockQty: 30,
        reorderPoint: 10,
        unitCost: "295000.00",
        unitPrice: "440000.00",
      },
      {
        organizationId: org1.id,
        sku: "PKG-5001",
        name: "Gelas Kertas Panas 12oz (Karton 500 pcs)",
        description: "Gelas kertas double-wall ramah lingkungan lengkap dengan tutup",
        categoryId: catMap["Gelas & Kemasan Takeaway"],
        stockQty: 45,
        reorderPoint: 15,
        unitCost: "375000.00",
        unitPrice: "550000.00",
      },
      {
        organizationId: org1.id,
        sku: "PKG-5002",
        name: "Gelas Plastik Es 16oz + Tutup (Karton 500 pcs)",
        description: "Gelas bening kokoh untuk es kopi susu dan minuman dingin",
        categoryId: catMap["Gelas & Kemasan Takeaway"],
        stockQty: 38,
        reorderPoint: 15,
        unitCost: "410000.00",
        unitPrice: "600000.00",
      },
      {
        organizationId: org1.id,
        sku: "PKG-5003",
        name: "Kantong Kertas Pastry (Karton 1000 pcs)",
        description: "Kantong kertas kraft anti-minyak untuk roti dan camilan",
        categoryId: catMap["Gelas & Kemasan Takeaway"],
        stockQty: 26,
        reorderPoint: 10,
        unitCost: "225000.00",
        unitPrice: "340000.00",
      },
    ])
    .returning();

  const prodMap = Object.fromEntries(insertedProducts.map((p) => [p.sku, p]));

  // 4. Pemasok (Tenant 1)
  const insertedSuppliers = await db
    .insert(suppliers)
    .values([
      {
        organizationId: org1.id,
        name: "PT Sangrai Kopi Nusantara",
        contactName: "Rina Wijaya",
        email: "order@sangraikopi.example",
        phone: "+62 21 555 0142",
        address: "Jl. Kemang Raya No. 42, Jakarta Selatan",
        leadTimeDays: 3,
      },
      {
        organizationId: org1.id,
        name: "CV Susu Segar Lembah Hijau",
        contactName: "Hendro Kusuma",
        email: "grosir@lembahhijau.example",
        phone: "+62 22 555 0198",
        address: "Jl. Setiabudi No. 88, Bandung",
        leadTimeDays: 2,
      },
      {
        organizationId: org1.id,
        name: "PT Sirup & Pangan Sejahtera",
        contactName: "Dewi Lestari",
        email: "supply@sirupsejahtera.example",
        phone: "+62 31 555 0174",
        address: "Jl. Raya Darmo No. 155, Surabaya",
        leadTimeDays: 5,
      },
      {
        organizationId: org1.id,
        name: "Toko Roti & Bahan Dapur Sentosa",
        contactName: "Kevin Tanoto",
        email: "b2b@rotisentosa.example",
        phone: "+62 21 555 0129",
        address: "Jl. Pluit Karang No. 71, Jakarta Utara",
        leadTimeDays: 2,
      },
      {
        organizationId: org1.id,
        name: "PT Kemasan Ramah Lingkungan",
        contactName: "Nadia Putri",
        email: "sales@kemasaneco.example",
        phone: "+62 21 555 0163",
        address: "Kawasan Industri Jababeka Blok C-12, Bekasi",
        leadTimeDays: 4,
      },
    ])
    .returning();

  const [supRoast, supDairy, supSyrup, supBakery, supEco] = insertedSuppliers;

  // 5. Pesanan Pembelian (Tenant 1)
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000);
  const daysFromNow = (d: number) => new Date(now.getTime() + d * 86400000);

  const [po1, po2, po3, po4, po5] = await db
    .insert(purchaseOrders)
    .values([
      {
        organizationId: org1.id,
        poNumber: "PO-2026-001",
        supplierId: supRoast.id,
        status: "RECEIVED",
        totalAmount: "7400000.00",
        notes: "Restok mingguan biji espresso & matcha diterima di gudang dapur",
        createdById: managerUser.id,
        approvedById: adminUser.id,
        expectedDate: daysAgo(12),
        receivedAt: daysAgo(10),
        createdAt: daysAgo(15),
      },
      {
        organizationId: org1.id,
        poNumber: "PO-2026-002",
        supplierId: supDairy.id,
        status: "APPROVED",
        totalAmount: "12600000.00",
        notes: "Restok mendesak susu oat & susu full cream untuk akhir pekan",
        createdById: managerUser.id,
        approvedById: adminUser.id,
        expectedDate: daysFromNow(2),
        createdAt: daysAgo(4),
      },
      {
        organizationId: org1.id,
        poNumber: "PO-2026-003",
        supplierId: supBakery.id,
        status: "PENDING_APPROVAL",
        totalAmount: "7700000.00",
        notes: "Stok alpukat & croissant menipis, perlu persetujuan segera",
        createdById: staffUser.id,
        expectedDate: daysFromNow(2),
        createdAt: daysAgo(2),
      },
      {
        organizationId: org1.id,
        poNumber: "PO-2026-004",
        supplierId: supEco.id,
        status: "DRAFT",
        totalAmount: "7850000.00",
        notes: "Pengadaan bulanan gelas kopi panas & dingin",
        createdById: managerUser.id,
        expectedDate: daysFromNow(5),
        createdAt: daysAgo(1),
      },
      {
        organizationId: org1.id,
        poNumber: "PO-2026-005",
        supplierId: supSyrup.id,
        status: "CANCELLED",
        totalAmount: "3300000.00",
        notes: "Dibatalkan — ganti ke varian sirup musiman",
        createdById: managerUser.id,
        approvedById: adminUser.id,
        createdAt: daysAgo(18),
      },
    ])
    .returning();

  await db.insert(purchaseOrderItems).values([
    { purchaseOrderId: po1.id, productId: prodMap["COF-1001"].id, quantity: 15, unitCost: "280000.00", receivedQty: 15 },
    { purchaseOrderId: po1.id, productId: prodMap["COF-1003"].id, quantity: 10, unitCost: "320000.00", receivedQty: 10 },
    { purchaseOrderId: po2.id, productId: prodMap["DRY-2001"].id, quantity: 20, unitCost: "390000.00", receivedQty: 0 },
    { purchaseOrderId: po2.id, productId: prodMap["DRY-2002"].id, quantity: 20, unitCost: "240000.00", receivedQty: 0 },
    { purchaseOrderId: po3.id, productId: prodMap["BKR-4003"].id, quantity: 10, unitCost: "350000.00", receivedQty: 0 },
    { purchaseOrderId: po3.id, productId: prodMap["BKR-4001"].id, quantity: 10, unitCost: "420000.00", receivedQty: 0 },
    { purchaseOrderId: po4.id, productId: prodMap["PKG-5001"].id, quantity: 10, unitCost: "375000.00", receivedQty: 0 },
    { purchaseOrderId: po4.id, productId: prodMap["PKG-5002"].id, quantity: 10, unitCost: "410000.00", receivedQty: 0 },
    { purchaseOrderId: po5.id, productId: prodMap["SYR-3002"].id, quantity: 20, unitCost: "165000.00", receivedQty: 0 },
  ]);

  // 6. Pesanan Penjualan / Katering (Tenant 1)
  const [so1, so2, so3, so4] = await db
    .insert(salesOrders)
    .values([
      {
        organizationId: org1.id,
        orderNumber: "SO-2026-101",
        customerName: "Katering Kantor PT Maju Jaya",
        customerEmail: "acara@majujaya.example",
        status: "FULFILLED",
        totalAmount: "4180000.00",
        notes: "Paket kopi pagi & croissant untuk rapat 60 peserta",
        createdById: staffUser.id,
        fulfilledAt: daysAgo(6),
        createdAt: daysAgo(8),
      },
      {
        organizationId: org1.id,
        orderNumber: "SO-2026-102",
        customerName: "Ruang Kerja Bersama Sudirman",
        customerEmail: "pantry@ruangsudirman.example",
        status: "PENDING",
        totalAmount: "3960000.00",
        notes: "Pengiriman rutin mingguan biji kopi & susu oat",
        createdById: managerUser.id,
        createdAt: daysAgo(2),
      },
      {
        organizationId: org1.id,
        orderNumber: "SO-2026-103",
        customerName: "Hotel Butik Menteng",
        customerEmail: "fb@hotelmenteng.example",
        status: "PENDING",
        totalAmount: "3510000.00",
        notes: "Restok pastry sarapan & bubuk matcha bar",
        createdById: staffUser.id,
        createdAt: daysAgo(1),
      },
      {
        organizationId: org1.id,
        orderNumber: "SO-2026-104",
        customerName: "Studio Desain Senopati",
        customerEmail: "studio@senopati.example",
        status: "CANCELLED",
        totalAmount: "1180000.00",
        notes: "Jadwal workshop klien ditunda",
        createdById: staffUser.id,
        createdAt: daysAgo(14),
      },
    ])
    .returning();

  await db.insert(salesOrderItems).values([
    { salesOrderId: so1.id, productId: prodMap["COF-1001"].id, quantity: 4, unitPrice: "450000.00" },
    { salesOrderId: so1.id, productId: prodMap["BKR-4001"].id, quantity: 3, unitPrice: "680000.00" },
    { salesOrderId: so1.id, productId: prodMap["PKG-5003"].id, quantity: 1, unitPrice: "340000.00" },
    { salesOrderId: so2.id, productId: prodMap["COF-1001"].id, quantity: 4, unitPrice: "450000.00" },
    { salesOrderId: so2.id, productId: prodMap["DRY-2001"].id, quantity: 4, unitPrice: "540000.00" },
    { salesOrderId: so3.id, productId: prodMap["BKR-4001"].id, quantity: 3, unitPrice: "680000.00" },
    { salesOrderId: so3.id, productId: prodMap["COF-1003"].id, quantity: 3, unitPrice: "490000.00" },
    { salesOrderId: so4.id, productId: prodMap["COF-1002"].id, quantity: 4, unitPrice: "295000.00" },
  ]);

  // 7. Pergerakan Stok (Tenant 1)
  await db.insert(stockMovements).values([
    {
      organizationId: org1.id,
      productId: prodMap["COF-1001"].id,
      type: "IN_PO",
      quantityDelta: 15,
      previousQty: 17,
      newQty: 32,
      referenceId: "PO-2026-001",
      reason: "Penerimaan pesanan pembelian PO-2026-001",
      performedById: staffUser.id,
      createdAt: daysAgo(10),
    },
    {
      organizationId: org1.id,
      productId: prodMap["COF-1003"].id,
      type: "IN_PO",
      quantityDelta: 10,
      previousQty: 8,
      newQty: 18,
      referenceId: "PO-2026-001",
      reason: "Penerimaan pesanan pembelian PO-2026-001",
      performedById: staffUser.id,
      createdAt: daysAgo(10),
    },
    {
      organizationId: org1.id,
      productId: prodMap["COF-1001"].id,
      type: "OUT_SALE",
      quantityDelta: -4,
      previousQty: 32,
      newQty: 28,
      referenceId: "SO-2026-101",
      reason: "Pemenuhan pesanan katering SO-2026-101",
      performedById: staffUser.id,
      createdAt: daysAgo(6),
    },
    {
      organizationId: org1.id,
      productId: prodMap["BKR-4001"].id,
      type: "OUT_SALE",
      quantityDelta: -3,
      previousQty: 25,
      newQty: 22,
      referenceId: "SO-2026-101",
      reason: "Pemenuhan pesanan katering SO-2026-101",
      performedById: staffUser.id,
      createdAt: daysAgo(6),
    },
    {
      organizationId: org1.id,
      productId: prodMap["BKR-4003"].id,
      type: "ADJUSTMENT",
      quantityDelta: -2,
      previousQty: 6,
      newQty: 4,
      referenceId: "WASTE-2026-W08",
      reason: "Pemeriksaan bahan dapur — alpukat terlalu matang dibuang",
      performedById: managerUser.id,
      createdAt: daysAgo(3),
    },
  ]);

  // 8. Log Audit (Tenant 1)
  await db.insert(auditLogs).values([
    {
      organizationId: org1.id,
      userId: adminUser.id,
      action: "APPROVE_PO",
      entityType: "PURCHASE_ORDER",
      entityId: String(po1.id),
      details: { poNumber: "PO-2026-001", totalAmount: "7400000.00" },
      createdAt: daysAgo(13),
    },
    {
      organizationId: org1.id,
      userId: staffUser.id,
      action: "RECEIVE_PO",
      entityType: "PURCHASE_ORDER",
      entityId: String(po1.id),
      details: { poNumber: "PO-2026-001", itemsReceived: 2 },
      createdAt: daysAgo(10),
    },
    {
      organizationId: org1.id,
      userId: staffUser.id,
      action: "FULFILL_SO",
      entityType: "SALES_ORDER",
      entityId: String(so1.id),
      details: { orderNumber: "SO-2026-101", customer: "Katering Kantor PT Maju Jaya" },
      createdAt: daysAgo(6),
    },
    {
      organizationId: org1.id,
      userId: adminUser.id,
      action: "APPROVE_PO",
      entityType: "PURCHASE_ORDER",
      entityId: String(po2.id),
      details: { poNumber: "PO-2026-002", totalAmount: "12600000.00" },
      createdAt: daysAgo(3),
    },
    {
      organizationId: org1.id,
      userId: managerUser.id,
      action: "ADJUST_STOCK",
      entityType: "PRODUCT",
      entityId: String(prodMap["BKR-4003"].id),
      details: { sku: "BKR-4003", delta: -2, reason: "Pemeriksaan bahan dapur" },
      createdAt: daysAgo(3),
    },
  ]);

  console.log("Seed Multi-Tenant SaaS berhasil dijalankan!");
  console.log("Tenant 1: Kopi Senopati Roastery (PRO) -> admin@stockflow.dev / password123");
  console.log("Tenant 2: Warung Bistro Kemang (FREE)   -> owner@bistrokemang.dev / password123");
}

seed()
  .catch((err) => {
    console.error("Seed gagal:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
