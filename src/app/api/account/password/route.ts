import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getCurrentSessionTokenHash, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { changePasswordSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });

  const parsed = changePasswordSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "नया पासवर्ड कम से कम 10 अक्षरों का होना चाहिए।" }, { status: 400 });
  }

  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, passwordHash: true }
  });
  if (!account || !(await bcrypt.compare(parsed.data.currentPassword, account.passwordHash))) {
    return NextResponse.json({ error: "वर्तमान पासवर्ड सही नहीं है।" }, { status: 401 });
  }
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return NextResponse.json({ error: "नया पासवर्ड पुराने पासवर्ड से अलग होना चाहिए।" }, { status: 400 });
  }

  const currentHash = await getCurrentSessionTokenHash();
  if (!currentHash) return NextResponse.json({ error: "वर्तमान लॉगिन सत्र नहीं मिला।" }, { status: 401 });

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
    prisma.userSession.deleteMany({ where: { userId: user.id, tokenHash: { not: currentHash } } })
  ]);

  return NextResponse.json({ ok: true, message: "पासवर्ड बदल गया है। अन्य डिवाइसों के लॉगिन बंद कर दिए गए हैं।" });
}
