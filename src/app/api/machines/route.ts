import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { machineSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });
  const machines = await prisma.machine.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, operatingSystem: true, cpuCores: true, memoryGb: true, storageGb: true, gpuClass: true, status: true, createdAt: true, updatedAt: true }
  });
  return NextResponse.json({ machines });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });
  const parsed = machineSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "कंप्यूटर की जानकारी सही नहीं है।" }, { status: 400 });

  const machine = await prisma.machine.create({
    data: {
      userId: user.id,
      name: parsed.data.name,
      operatingSystem: parsed.data.operatingSystem,
      cpuCores: parsed.data.cpuCores,
      memoryGb: parsed.data.memoryGb,
      storageGb: parsed.data.storageGb,
      gpuClass: parsed.data.gpuClass === "NONE" ? null : parsed.data.gpuClass,
      status: "DRAFT"
    },
    select: { id: true, name: true, operatingSystem: true, cpuCores: true, memoryGb: true, storageGb: true, gpuClass: true, status: true }
  });
  return NextResponse.json({ machine, message: "कॉन्फ़िगरेशन सुरक्षित है। सर्वर प्रदाता जुड़ने तक कंप्यूटर शुरू नहीं किया जा सकता।" }, { status: 201 });
}