import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({
    ok: true,
    source: "ktop",
    message: "Live telemetry is polled directly from KTOP Read API endpoints.",
  });
}
