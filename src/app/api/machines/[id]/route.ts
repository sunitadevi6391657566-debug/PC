import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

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