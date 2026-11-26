import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { categories, organizations, users } from "@/db/schema";
import { createSession, hashPassword } from "@/lib/auth";

const registerSchema = z.object({
  organizationName: z.string().min(2, "Nama kafe/restoran minimal 2 karakter"),
  name: z.string().min(2, "Nama lengkap minimal 2 karakter"),
  email: z.string().email("Masukkan alamat email yang valid"),
  password: z.string().min(6, "Kata sandi minimal 6 karakter"),
});

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "workspace";
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message ?? "Data pendaftaran tidak valid" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase().trim();
    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existingUser) {
      return NextResponse.json(
        { error: "Email sudah terdaftar. Silakan masuk atau gunakan email lain." },
        { status: 409 }
      );
    }

    const baseSlug = slugify(parsed.data.organizationName);
    const uniqueSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
    const passwordHash = await hashPassword(parsed.data.password);

    const { org, user } = await db.transaction(async (tx) => {
      const [createdOrg] = await tx
        .insert(organizations)
        .values({
          name: parsed.data.organizationName.trim(),
          slug: uniqueSlug,
          plan: "FREE",
        })
        .returning();

      const [createdUser] = await tx
        .insert(users)
        .values({
          organizationId: createdOrg.id,
          name: parsed.data.name.trim(),
          email,
          passwordHash,
          role: "ADMIN",
        })
        .returning();

      await tx.insert(categories).values([
        {
          organizationId: createdOrg.id,
          name: "Biji Kopi & Teh",
          description: "Biji espresso, filter roast, dan teh",
        },
        {
          organizationId: createdOrg.id,
          name: "Susu & Dairy",
          description: "Susu segar, susu oat, dan krimer",
        },
        {
          organizationId: createdOrg.id,
          name: "Sirup & Perasa",
          description: "Sirup dan saus perasa minuman",
        },
        {
          organizationId: createdOrg.id,
          name: "Bahan Roti & Dapur",
          description: "Bahan makanan, pastry, dan dapur",
        },
        {
          organizationId: createdOrg.id,
          name: "Gelas & Kemasan Takeaway",
          description: "Gelas, tutup, dan kemasan",
        },
      ]);

      return { org: createdOrg, user: createdUser };
    });

    const sessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: org.id,
      organizationName: org.name,
      organizationPlan: org.plan,
    };

    await createSession(sessionUser);

    return NextResponse.json({ user: sessionUser }, { status: 201 });
  } catch (error) {
    console.error("POST /api/auth/register error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan server" },
      { status: 500 }
    );
  }
}
