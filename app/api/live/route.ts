import { NextResponse } from "next/server";
import { connection } from "next/server";
import { computeCampusSummary, getAllNodesLive } from "@/lib/nodes-server";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET() {
  await connection();

  const { response, histories } = await getAllNodesLive();
  const nodes = response.nodes;
  const primaryNode = nodes[0];
  const primaryHistory = primaryNode ? histories.get(primaryNode.id) ?? [] : [];
  const summary = computeCampusSummary(nodes);

  const latest = {
    createdAt: primaryNode?.updatedAt ?? response.updatedAt,
    aqi: summary.avgAqi,
    pm25: summary.avgPm25,
    pm10: summary.avgPm10,
    temperature: summary.temperature,
    humidity: summary.humidity,
    co2: summary.co2,
    noise: summary.noise,
    status: summary.overallStatus,
  };

  return NextResponse.json(
    {
      updatedAt: response.updatedAt,
      stale: response.stale,
      latest,
      history: primaryHistory,
      nodes,
      summary,
    },
    { headers: NO_CACHE_HEADERS }
  );
}
