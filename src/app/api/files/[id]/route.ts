import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function validFileName(value: unknown): value is string {
  return typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= 255 &&
    !/[\\/\u0000-\u001f]/.test(value);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });

  const { id } = await context.params;
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "अनुरोध का डेटा सही नहीं है।" }, { status: 400 }); }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "फ़ाइल की जानकारी सही नहीं है।" }, { status: 400 });
  }

  const data = body as { originalName?: unknown; folderId?: unknown };
  const hasName = Object.prototype.hasOwnProperty.call(data, "originalName");
  const hasFolder = Object.prototype.hasOwnProperty.call(data, "folderId");
  if (!hasName && !hasFolder) {
    return NextResponse.json({ error: "बदलने के लिए फ़ाइल का नाम या फ़ोल्डर दें।" }, { status: 400 });
  }
  if (hasName && !validFileName(data.originalName)) {
    return NextResponse.json({ error: "फ़ाइल का नाम 1 से 255 अक्षरों का होना चाहिए; / और \\ मान्य नहीं हैं।" }, { status: 400 });
  }
  if (hasFolder && data.folderId !== null && typeof data.folderId !== "string") {
    return NextResponse.json({ error: "लक्ष्य फ़ोल्डर सही नहीं है।" }, { status: 400 });
  }

  const existing = await prisma.workspaceFile.findFirst({
    where: { id, userId: user.id },
    select: { id: true, folderId: true, originalName: true },
  });
  if (!existing) return NextResponse.json({ error: "फ़ाइल नहीं मिली।" }, { status: 404 });

  const folderId = hasFolder ? data.folderId as string | null : existing.folderId;
  if (folderId) {
    const folder = await prisma.workspaceFolder.findFirst({
      where: { id: folderId, userId: user.id },
      select: { id: true },
    });
    if (!folder) return NextResponse.json({ error: "लक्ष्य फ़ोल्डर उपलब्ध नहीं है।" }, { status: 404 });
  }

  const originalName = hasName ? (data.originalName as string).trim() : existing.originalName;
  const duplicate = await prisma.workspaceFile.findFirst({
    where: { userId: user.id, folderId, originalName, id: { not: id } },
    select: { id: true },
  });
  if (duplicate) return NextResponse.json({ error: "इस फ़ोल्डर में इसी नाम की फ़ाइल पहले से मौजूद है।" }, { status: 409 });

  const updated = await prisma.workspaceFile.updateMany({
    where: { id, userId: user.id },
    data: { originalName, folderId },
  });
  if (updated.count !== 1) return NextResponse.json({ error: "फ़ाइल अपडेट नहीं हो सकी।" }, { status: 409 });

  return NextResponse.json({
    file: { id, originalName, folderId },
    message: hasFolder && (folderId !== existing.folderId)
      ? "फ़ाइल का फ़ोल्डर बदल दिया गया है।"
      : "फ़ाइल का नाम बदल दिया गया है।",
    metadataOnly: true,
  });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });
  const { id } = await context.params;

  const deleted = await prisma.workspaceFile.deleteMany({ where: { id, userId: user.id } });
  if (deleted.count !== 1) return NextResponse.json({ error: "फ़ाइल नहीं मिली या पहले ही हटाई जा चुकी है।" }, { status: 404 });

  return NextResponse.json({
    ok: true,
    metadataOnly: true,
    message: "फ़ाइल का डेटाबेस रिकॉर्ड हटा दिया गया है। वास्तविक स्टोरेज अभी जुड़ा नहीं है, इसलिए किसी स्टोरेज ऑब्जेक्ट को हटाने का दावा नहीं किया जा रहा।",
  });
}
