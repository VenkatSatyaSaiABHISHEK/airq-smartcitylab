import crypto from "node:crypto";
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

function isAuthorizedToken(provided: string): boolean {
  const expected = process.env.CAMPUS_READ_TOKEN?.trim();
  if (!expected || !provided) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: COMMON_API_HEADERS });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  await connection();
  const { token } = await params;

  if (!isAuthorizedToken(token)) {
    return NextResponse.json(
      { success: false, error: "Not found" },
      { status: 404, headers: COMMON_API_HEADERS }
    );
  }

  try {
    const { response, histories } = await getAllNodesLive();
    const summary = computeCampusSummary(response.nodes);
    const activeNodes = response.nodes.filter(
      (n) =>
        n.status !== "Offline" &&
        (n.pm25 !== null || n.pm10 !== null || n.aqi !== null)
    ).length;

    const primaryNode = response.nodes[0];
    const history = primaryNode ? histories.get(primaryNode.id) ?? [] : [];

    const nodes = response.nodes.map((n) => ({
      id: n.id,
      nodeNumber: n.nodeNumber,
      name: n.name,
      location: n.location,
      status: n.status,
      aqi: n.aqi,
      pm25: n.pm25,
      pm10: n.pm10,
      temperature: n.temperature,
      humidity: n.humidity,
      noise: n.noise ?? null,
      co2: n.co2,
      mapPosition: n.mapPosition,
      isLive: n.isLive,
      stale: n.stale,
      updatedAt: n.updatedAt,
    }));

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
        nodes,
        history,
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
