import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/auth";
import { registerSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const parsed = registerSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "कृपया सही नाम, ईमेल और कम से कम 10 अक्षरों का पासवर्ड दें।" }, { status: 400 });

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) return NextResponse.json({ error: "इस ईमेल से खाता पहले से मौजूद है।" }, { status: 409 });

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const user = await prisma.user.create({
      data: { email, passwordHash, displayName: parsed.data.displayName.trim() },
      select: { id: true, email: true, displayName: true }
    });
    await createSession(user.id);
    return NextResponse.json({ user }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "खाता नहीं बन सका। डेटाबेस सेटअप जाँचें।" }, { status: 500 });
  }
}