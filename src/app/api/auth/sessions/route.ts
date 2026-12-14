import { NextResponse } from "next/server";
import { getCurrentSessionTokenHash, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });

  const currentHash = await getCurrentSessionTokenHash();
  const now = new Date();
  await prisma.userSession.deleteMany({ where: { userId: user.id, expiresAt: { lte: now } } });

  const sessions = await prisma.userSession.findMany({
    where: { userId: user.id, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true, expiresAt: true, tokenHash: true }
  });

  return NextResponse.json({
    sessions: sessions.map(({ id, createdAt, expiresAt, tokenHash }) => ({
      id,
      createdAt,
      expiresAt,
      current: tokenHash === currentHash
    }))
  });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });

  const currentHash = await getCurrentSessionTokenHash();
  if (!currentHash) return NextResponse.json({ error: "वर्तमान सत्र नहीं मिला।" }, { status: 401 });

  const result = await prisma.userSession.deleteMany({
    where: { userId: user.id, tokenHash: { not: currentHash } }
  });

  return NextResponse.json({
    ok: true,
    revokedCount: result.count,
    message: result.count
      ? result.count + " अन्य डिवाइस/ब्राउज़र से लॉगआउट कर दिया गया है।"
      : "इस खाते का कोई अन्य सक्रिय लॉगिन नहीं मिला।"
  });
}
