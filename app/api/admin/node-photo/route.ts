import { promises as fs } from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  if (cookieStore.get("kscl_admin_session")?.value !== "verified") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const rawId = formData.get("nodeId");
    const file = formData.get("file");

    const nodeId = Number(rawId);
    if (!Number.isInteger(nodeId) || nodeId < 1 || nodeId > 99) {
      return NextResponse.json({ error: "Invalid nodeId" }, { status: 400 });
    }

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Image file is required" }, { status: 400 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const nodesDir = path.join(process.cwd(), "public", "nodes");
    await fs.mkdir(nodesDir, { recursive: true });
    const targetPath = path.join(nodesDir, `node-${nodeId}.jpg`);
    await fs.writeFile(targetPath, bytes);

    return NextResponse.json({
      ok: true,
      path: `/nodes/node-${nodeId}.jpg`,
      updatedAt: Date.now(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to upload photo";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
