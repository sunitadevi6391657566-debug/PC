import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const fileTypeFilters = {
  image: { mimeType: { startsWith: "image/" } },
  video: { mimeType: { startsWith: "video/" } },
  audio: { mimeType: { startsWith: "audio/" } },
  document: {
    OR: [
      { mimeType: { contains: "pdf" } },
      { mimeType: { contains: "word" } },
      { mimeType: { contains: "officedocument" } },
      { mimeType: { contains: "text/" } },
      { mimeType: { contains: "spreadsheet" } },
      { mimeType: { contains: "presentation" } },
    ],
  },
  other: {
    NOT: [
      { mimeType: { startsWith: "image/" } },
      { mimeType: { startsWith: "video/" } },
      { mimeType: { startsWith: "audio/" } },
      { mimeType: { contains: "pdf" } },
      { mimeType: { contains: "word" } },
      { mimeType: { contains: "officedocument" } },
      { mimeType: { contains: "text/" } },
      { mimeType: { contains: "spreadsheet" } },
      { mimeType: { contains: "presentation" } },
    ],
  },
} as const;

type FileType = keyof typeof fileTypeFilters;

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const folderId = params.get("folderId");
  const parsedLimit = Number(params.get("limit") || 50);
  const limit = Number.isInteger(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 50;
  const parsedOffset = Number(params.get("offset") || 0);
  const offset = Number.isInteger(parsedOffset) ? Math.min(Math.max(parsedOffset, 0), 10000) : 0;
  const search = (params.get("q") || "").trim().slice(0, 100);
  const requestedType = params.get("type") || "";
  const type = Object.prototype.hasOwnProperty.call(fileTypeFilters, requestedType)
    ? requestedType as FileType
    : null;

  if (folderId) {
    const folder = await prisma.workspaceFolder.findFirst({
      where: { id: folderId, userId: user.id },
      select: { id: true },
    });
    if (!folder) return NextResponse.json({ error: "यह फ़ोल्डर उपलब्ध नहीं है।" }, { status: 404 });
  }

  const where: Prisma.WorkspaceFileWhereInput = {
    userId: user.id,
    folderId: folderId || null,
    ...(search ? { originalName: { contains: search, mode: "insensitive" as const } } : {}),
    ...(type ? fileTypeFilters[type] : {}),
  };

  const [files, matchingCount, usage] = await Promise.all([
    prisma.workspaceFile.findMany({
      where,
      orderBy: [{ originalName: "asc" }, { createdAt: "desc" }],
      skip: offset,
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
    }),
    prisma.workspaceFile.count({ where }),
    prisma.workspaceFile.aggregate({
      where: { userId: user.id },
      _count: { _all: true },
      _sum: { sizeBytes: true },
    }),
  ]);

  const totalCount = usage._count._all;
  const totalBytes = usage._sum.sizeBytes ?? BigInt(0);

  return NextResponse.json({
    files: files.map((file) => ({ ...file, sizeBytes: file.sizeBytes.toString() })),
    pagination: { limit, offset, matchingCount, hasMore: offset + files.length < matchingCount },
    storage: {
      configured: false,
      metadataOnly: true,
      fileCount: totalCount,
      totalBytes: totalBytes.toString(),
      message: "यह आँकड़ा केवल डेटाबेस में दर्ज फ़ाइल मेटाडेटा का है; वास्तविक क्लाउड स्टोरेज उपयोग नहीं। वास्तविक अपलोड/डाउनलोड के लिए persistent storage provider अभी जोड़ना बाकी है।",
    },
  });
}
