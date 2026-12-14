import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });

  const { id } = await context.params;
  const source = await prisma.machine.findFirst({
    where: { id, userId: user.id },
    select: {
      name: true,
      operatingSystem: true,
      cpuCores: true,
      memoryGb: true,
      storageGb: true,
      gpuClass: true
    }
  });
  if (!source) return NextResponse.json({ error: "कंप्यूटर कॉन्फ़िगरेशन नहीं मिली।" }, { status: 404 });

  const suffix = " (कॉपी)";
  const name = source.name.slice(0, 60 - suffix.length) + suffix;
  const machine = await prisma.machine.create({
    data: {
      userId: user.id,
      name,
      operatingSystem: source.operatingSystem,
      cpuCores: source.cpuCores,
      memoryGb: source.memoryGb,
      storageGb: source.storageGb,
      gpuClass: source.gpuClass,
      status: "DRAFT"
    },
    select: {
      id: true,
      name: true,
      operatingSystem: true,
      cpuCores: true,
      memoryGb: true,
      storageGb: true,
      gpuClass: true,
      status: true,
      createdAt: true,
      updatedAt: true
    }
  });

  return NextResponse.json({
    machine,
    message: "कॉन्फ़िगरेशन की नई कॉपी बन गई है। यह अलग ड्राफ्ट है; इससे कोई सर्वर शुरू या शुल्क नहीं लगा।"
  }, { status: 201 });
}
