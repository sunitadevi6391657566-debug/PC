import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });

  const records = await prisma.usageRecord.findMany({
    where: { machine: { userId: user.id } },
    orderBy: { measuredAt: "desc" },
    take: 100,
    select: {
      id: true, machineId: true, measuredAt: true, cpuSeconds: true,
      gpuSeconds: true, storageGbHours: true, amountMinor: true, currency: true, source: true
    }
  });
  const totalMinor = records.reduce((sum, record) => sum + record.amountMinor, 0);
  return NextResponse.json({
    records,
    total: { amountMinor: totalMinor, currency: records[0]?.currency ?? "INR" },
    note: "केवल सत्यापित provider usage रिकॉर्ड यहाँ दिखाई देंगे। अभी provider जुड़ा नहीं है, इसलिए कोई अनुमानित बिल नहीं बनाया जाता।"
  });
}