import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { profileSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "लॉगिन आवश्यक है।" }, { status: 401 });

  const parsed = profileSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "नाम 2 से 60 अक्षरों के बीच होना चाहिए।" }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { displayName: parsed.data.displayName },
    select: { id: true, email: true, displayName: true }
  });
  return NextResponse.json({ user: updated, message: "प्रोफाइल अपडेट हो गई है।" });
}
