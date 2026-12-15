import { NextResponse } from "next/server";
import { connection } from "next/server";
import { getAllNodesLive } from "@/lib/nodes-server";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET() {
  await connection();

  try {
    const { response } = await getAllNodesLive();
    return NextResponse.json(response, { headers: NO_CACHE_HEADERS });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load nodes";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
