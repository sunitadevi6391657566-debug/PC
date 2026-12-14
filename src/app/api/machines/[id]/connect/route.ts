import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });

  const { id } = await context.params;
  const machine = await prisma.machine.findFirst({
    where: { id, userId: user.id },
    select: { id: true, status: true, provider: true, providerRef: true }
  });
  if (!machine) return NextResponse.json({ error: "कंप्यूटर नहीं मिला।" }, { status: 404 });

  if (machine.status !== "READY" && machine.status !== "CONNECTED") {
    return NextResponse.json({
      error: "रिमोट डेस्कटॉप तभी खुलेगा जब क्लाउड कंप्यूटर वास्तविक प्रदाता पर तैयार हो।",
      status: machine.status
    }, { status: 409 });
  }

  if (!machine.provider || !machine.providerRef) {
    return NextResponse.json({
      error: "इस कंप्यूटर के साथ सत्यापित क्लाउड प्रदाता नहीं जुड़ा है। कोई रिमोट सत्र नहीं बनाया गया।"
    }, { status: 503 });
  }

  // Fail closed until a reviewed gateway adapter is configured.
  // Never manufacture a gateway URL, token, or connected state here.
  return NextResponse.json({
    error: "रिमोट डेस्कटॉप गेटवे अभी कॉन्फ़िगर नहीं है। कोई सत्र या एक्सेस टोकन जारी नहीं किया गया।"
  }, { status: 503 });
}
