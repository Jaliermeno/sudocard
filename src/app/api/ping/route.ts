import { NextResponse } from "next/server";
import { ensureDatabaseKeepAliveScheduler, pingDatabase } from "@/lib/db";

export async function GET() {
  ensureDatabaseKeepAliveScheduler();
  const result = await pingDatabase();
  return NextResponse.json(result, {
    status: result.ok ? 200 : 503,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}

export async function POST() {
  ensureDatabaseKeepAliveScheduler();
  const result = await pingDatabase();
  return NextResponse.json(result, {
    status: result.ok ? 200 : 503,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
