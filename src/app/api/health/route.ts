import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    ok: true,
    application: "CloudLink PC",
    databaseConfigured: Boolean(process.env.DATABASE_URL),
    computeProviderEnabled: process.env.COMPUTE_PROVIDER_ENABLED === "true",
    note: "Application health only; this does not mean a cloud computer is running."
  });
}