import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { remoteDesktopGateway } from "@/lib/providers/http-remote-desktop-gateway";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });

  const { id } = await context.params;
  const machine = await prisma.machine.findFirst({
    where: { id, userId: user.id },
    select: { id: true, providerRef: true }
  });
  if (!machine) return NextResponse.json({ error: "कंप्यूटर नहीं मिला।" }, { status: 404 });
  if (!machine.providerRef) {
    return NextResponse.json({ error: "इस कंप्यूटर का सत्यापित प्रदाता संदर्भ उपलब्ध नहीं है।" }, { status: 409 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "सत्र विवरण सही नहीं है।" }, { status: 400 });
  }
  const sessionId = payload && typeof payload === "object"
    ? (payload as Record<string, unknown>).sessionId
    : null;
  if (typeof sessionId !== "string" || sessionId.length < 1 || sessionId.length > 256) {
    return NextResponse.json({ error: "सत्र ID सही नहीं है।" }, { status: 400 });
  }

  try {
    await remoteDesktopGateway.revokeSession({
      sessionId,
      providerRef: machine.providerRef
    });
    return NextResponse.json({ ok: true, revoked: true }, {
      headers: { "Cache-Control": "no-store, private" }
    });
  } catch {
    return NextResponse.json({ error: "गेटवे सत्र रद्द नहीं कर सका।" }, { status: 502 });
  }
}
