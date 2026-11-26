import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StockFlow ERP — Manajemen Inventaris, Pengadaan & Pesanan Kafe/Restoran",
  description:
    "Mini-ERP modern untuk pelacakan stok bahan baku, alur pengadaan pemasok, pemenuhan pesanan, dan kepatuhan audit.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
