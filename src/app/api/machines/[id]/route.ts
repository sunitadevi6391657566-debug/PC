import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { machineSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });

  const { id } = await context.params;
  const parsed = machineSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "कंप्यूटर की जानकारी सही नहीं है।" }, { status: 400 });
  }

  const existing = await prisma.machine.findFirst({
    where: { id, userId: user.id },
    select: { id: true, status: true }
  });
  if (!existing) return NextResponse.json({ error: "कंप्यूटर नहीं मिला।" }, { status: 404 });
  if (!["DRAFT", "STOPPED", "FAILED"].includes(existing.status)) {
    return NextResponse.json({ error: "केवल बंद या ड्राफ्ट कॉन्फ़िगरेशन बदली जा सकती है।" }, { status: 409 });
  }

  const machine = await prisma.machine.update({
    where: { id: existing.id },
    data: {
      name: parsed.data.name,
      operatingSystem: parsed.data.operatingSystem,
      cpuCores: parsed.data.cpuCores,
      memoryGb: parsed.data.memoryGb,
      storageGb: parsed.data.storageGb,
      gpuClass: parsed.data.gpuClass === "NONE" ? null : parsed.data.gpuClass
    },
    select: { id: true, name: true, operatingSystem: true, cpuCores: true, memoryGb: true, storageGb: true, gpuClass: true, status: true }
  });

  return NextResponse.json({ machine, message: "कंप्यूटर कॉन्फ़िगरेशन अपडेट हो गई है।" });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });
  const { id } = await context.params;
  const machine = await prisma.machine.findFirst({ where: { id, userId: user.id } });
  if (!machine) return NextResponse.json({ error: "कंप्यूटर नहीं मिला।" }, { status: 404 });
  if (machine.status !== "DRAFT" && machine.status !== "STOPPED" && machine.status !== "FAILED") {
    return NextResponse.json({ error: "चल रही या provisioning मशीन हटाई नहीं जा सकती। पहले provider से सुरक्षित रूप से बंद करना आवश्यक है।" }, { status: 409 });
  }
  await prisma.machine.delete({ where: { id: machine.id } });
  return NextResponse.json({ ok: true, deleted: true });
}