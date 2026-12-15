import { NextResponse } from "next/server";
import { connection } from "next/server";
import { getAllNodesLive } from "@/lib/nodes-server";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET(request: Request) {
  await connection();
  const hours = Number(new URL(request.url).searchParams.get("hours") ?? "24");
  const cutoff = Date.now() - Math.max(1, hours) * 60 * 60 * 1000;

  try {
    const { response, histories } = await getAllNodesLive();
    const primary = response.nodes[0];
    const points = primary ? histories.get(primary.id) ?? [] : [];
    const filtered = points.filter((pt) => {
      const ts = Date.parse(pt.createdAt);
      return Number.isNaN(ts) || ts >= cutoff;
    });

    return NextResponse.json(
      {
        hours,
        updatedAt: response.updatedAt,
        trend: filtered,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load trend";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
