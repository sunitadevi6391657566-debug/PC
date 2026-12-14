import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function validName(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 &&
    value.trim().length <= 80 && !/[\\/\\\\\\u0000-\\u001f]/.test(value);
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });
  const parentId = new URL(request.url).searchParams.get("parentId");
  if (parentId) {
    const parent = await prisma.workspaceFolder.findFirst({ where: { id: parentId, userId: user.id }, select: { id: true } });
    if (!parent) return NextResponse.json({ error: "यह फ़ोल्डर उपलब्ध नहीं है।" }, { status: 404 });
  }
  const folders = await prisma.workspaceFolder.findMany({
    where: { userId: user.id, parentId: parentId || null },
    orderBy: [{ name: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, parentId: true, createdAt: true, updatedAt: true, _count: { select: { children: true } } }
  });
  return NextResponse.json({ folders, files: [], storage: { configured: false, message: "फ़ाइलों का वास्तविक अपलोड/डाउनलोड persistent storage provider जुड़ने के बाद सक्रिय होगा।" } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "अनुरोध का डेटा सही नहीं है।" }, { status: 400 }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "फ़ोल्डर की जानकारी सही नहीं है।" }, { status: 400 });
  const data = body as { name?: unknown; parentId?: unknown };
  if (!validName(data.name)) return NextResponse.json({ error: "फ़ोल्डर का नाम 1 से 80 अक्षरों का होना चाहिए; / और \\ मान्य नहीं हैं।" }, { status: 400 });
  const parentId = typeof data.parentId === "string" && data.parentId ? data.parentId : null;
  if (data.parentId !== undefined && data.parentId !== null && typeof data.parentId !== "string") return NextResponse.json({ error: "मूल फ़ोल्डर सही नहीं है।" }, { status: 400 });
  if (parentId) {
    const parent = await prisma.workspaceFolder.findFirst({ where: { id: parentId, userId: user.id }, select: { id: true } });
    if (!parent) return NextResponse.json({ error: "मूल फ़ोल्डर नहीं मिला।" }, { status: 404 });
  }
  const duplicate = await prisma.workspaceFolder.findFirst({ where: { userId: user.id, parentId, name: data.name.trim() }, select: { id: true } });
  if (duplicate) return NextResponse.json({ error: "इसी नाम का फ़ोल्डर यहाँ पहले से मौजूद है।" }, { status: 409 });
  const folder = await prisma.workspaceFolder.create({ data: { userId: user.id, parentId, name: data.name.trim() }, select: { id: true, name: true, parentId: true, createdAt: true, updatedAt: true } });
  return NextResponse.json({ folder, message: "फ़ोल्डर डेटाबेस में सुरक्षित हो गया है।" }, { status: 201 });
}
