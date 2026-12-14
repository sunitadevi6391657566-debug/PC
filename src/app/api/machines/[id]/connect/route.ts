import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { remoteDesktopGateway } from "@/lib/providers/http-remote-desktop-gateway";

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

  try {
    const session = await remoteDesktopGateway.createSession({
      machineId: machine.id,
      ownerId: user.id,
      providerRef: machine.providerRef,
      expiresInSeconds: 3600
    });

    return NextResponse.json({
      session: {
        sessionId: session.sessionId,
        gatewayUrl: session.gatewayUrl,
        accessToken: session.accessToken,
        protocol: session.protocol,
        expiresAt: session.expiresAt.toISOString(),
        iceServers: session.iceServers
      }
    }, {
      headers: {
        "Cache-Control": "no-store, private",
        "Pragma": "no-cache"
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gateway unavailable.";
    const unconfigured = message.includes("not configured");
    return NextResponse.json({
      error: unconfigured
        ? "रिमोट डेस्कटॉप गेटवे कॉन्फ़िगर नहीं है। कोई सत्र या टोकन जारी नहीं किया गया।"
        : "रिमोट डेस्कटॉप गेटवे से सुरक्षित सत्र नहीं बन सका।"
    }, { status: unconfigured ? 503 : 502 });
  }
}
