import { NextResponse } from "next/server";
import { connection } from "next/server";
import { computeCampusSummary, getAllNodesLive } from "@/lib/nodes-server";

const COMMON_API_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: COMMON_API_HEADERS });
}

export async function GET() {
  await connection();

  try {
    const { response } = await getAllNodesLive();
    const summary = computeCampusSummary(response.nodes);
    const activeNodes = response.nodes.filter(
      (n) => n.status !== "Offline" && (n.pm25 !== null || n.pm10 !== null || n.aqi !== null)
    ).length;

    return NextResponse.json(
      {
        success: true,
        campus: "KIET Campus",
        standard: "India CPCB NAQI",
        updatedAt: response.updatedAt,
        stale: response.stale,
        activeNodes,
        totalNodes: summary.counts.total,
        aqi: summary.avgAqi,
        peakAqi: summary.peakAqi,
        status: summary.overallStatus,
        pm25: summary.avgPm25,
        pm10: summary.avgPm10,
        temperature: summary.temperature,
        humidity: summary.humidity,
        noise: summary.noise,
        co2: summary.co2,
        counts: summary.counts,
      },
      { headers: COMMON_API_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load campus air quality";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500, headers: COMMON_API_HEADERS }
    );
  }
}
