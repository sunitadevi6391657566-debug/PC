import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function validName(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 &&
    value.trim().length <= 80 && !/[\/\\\u0000-\u001f]/.test(value);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });
  const { id } = await context.params;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "अनुरोध का डेटा सही नहीं है।" }, { status: 400 }); }
  const name = body && typeof body === "object" ? (body as { name?: unknown }).name : undefined;
  if (!validName(name)) return NextResponse.json({ error: "फ़ोल्डर का नाम 1 से 80 अक्षरों का होना चाहिए।" }, { status: 400 });
  const folder = await prisma.workspaceFolder.findFirst({ where: { id, userId: user.id } });
  if (!folder) return NextResponse.json({ error: "फ़ोल्डर नहीं मिला।" }, { status: 404 });
  const duplicate = await prisma.workspaceFolder.findFirst({ where: { userId: user.id, parentId: folder.parentId, name: name.trim(), id: { not: id } }, select: { id: true } });
  if (duplicate) return NextResponse.json({ error: "इसी जगह इस नाम का दूसरा फ़ोल्डर मौजूद है।" }, { status: 409 });
  const updated = await prisma.workspaceFolder.update({ where: { id }, data: { name: name.trim() }, select: { id: true, name: true, parentId: true, updatedAt: true } });
  return NextResponse.json({ folder: updated, message: "फ़ोल्डर का नाम बदल दिया गया है।" });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });
  const { id } = await context.params;
  const folder = await prisma.workspaceFolder.findFirst({ where: { id, userId: user.id }, select: { id: true, _count: { select: { children: true } } } });
  if (!folder) return NextResponse.json({ error: "फ़ोल्डर नहीं मिला।" }, { status: 404 });
  const deleted = await prisma.workspaceFolder.deleteMany({
    where: { id, userId: user.id, children: { none: {} } }
  });
  if (deleted.count === 0) return NextResponse.json({ error: "पहले इसके अंदर के फ़ोल्डर हटाएँ; खाली फ़ोल्डर ही हटाया जा सकता है।" }, { status: 409 });
  return NextResponse.json({ ok: true, message: "खाली फ़ोल्डर हटा दिया गया है।" });
}
