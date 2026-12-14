import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const folderId = params.get("folderId");
  const parsedLimit = Number(params.get("limit") || 50);
  const limit = Number.isInteger(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 50;

  if (folderId) {
    const folder = await prisma.workspaceFolder.findFirst({
      where: { id: folderId, userId: user.id },
      select: { id: true },
    });
    if (!folder) return NextResponse.json({ error: "यह फ़ोल्डर उपलब्ध नहीं है।" }, { status: 404 });
  }

  const files = await prisma.workspaceFile.findMany({
    where: { userId: user.id, folderId: folderId || null },
    orderBy: [{ originalName: "asc" }, { createdAt: "desc" }],
    take: limit,
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
      checksum: true,
      folderId: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({
    files: files.map((file) => ({ ...file, sizeBytes: file.sizeBytes.toString() })),
    limit,
    storage: {
      configured: false,
      message: "यह सूची केवल सुरक्षित रूप से दर्ज फ़ाइल मेटाडेटा दिखाती है। वास्तविक फ़ाइल अपलोड/डाउनलोड के लिए persistent storage provider अभी जोड़ना बाकी है।",
    },
  });
}
