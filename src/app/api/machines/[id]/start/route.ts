import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });
  const { id } = await context.params;
  const machine = await prisma.machine.findFirst({ where: { id, userId: user.id }, select: { id: true, status: true } });
  if (!machine) return NextResponse.json({ error: "कंप्यूटर नहीं मिला।" }, { status: 404 });
  if (process.env.COMPUTE_PROVIDER_ENABLED !== "true") {
    return NextResponse.json({ error: "अभी कोई वास्तविक क्लाउड सर्वर प्रदाता जुड़ा नहीं है। कोई कंप्यूटर शुरू नहीं किया गया और कोई शुल्क नहीं लगा।" }, { status: 503 });
  }
  return NextResponse.json({ error: "Provider adapter is not implemented. Starting is safely blocked." }, { status: 501 });
}