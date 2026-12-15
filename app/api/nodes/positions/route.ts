import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  DEFAULT_NODE_POSITIONS,
  type NodePositionsStore,
} from "@/lib/node-positions";

const POSITIONS_FILE = path.join(process.cwd(), "lib", "node-positions.json");

const coordSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
});

const realCoordSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const patchSchema = z.object({
  campus: z.record(z.string(), coordSchema).optional(),
  explore: z.record(z.string(), coordSchema).optional(),
  real: z.record(z.string(), realCoordSchema).optional(),
  reset: z.boolean().optional(),
});

async function readStore(): Promise<NodePositionsStore> {
  try {
    const raw = await fs.readFile(POSITIONS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<NodePositionsStore>;
    return {
      campus: { ...DEFAULT_NODE_POSITIONS.campus, ...(parsed.campus ?? {}) },
      explore: { ...DEFAULT_NODE_POSITIONS.explore, ...(parsed.explore ?? {}) },
      real: { ...DEFAULT_NODE_POSITIONS.real, ...(parsed.real ?? {}) },
    };
  } catch {
    return {
      campus: { ...DEFAULT_NODE_POSITIONS.campus },
      explore: { ...DEFAULT_NODE_POSITIONS.explore },
      real: { ...DEFAULT_NODE_POSITIONS.real },
    };
  }
}

export async function GET() {
  const store = await readStore();
  return NextResponse.json(store, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid pin coordinates payload" },
        { status: 400 }
      );
    }

    const nextStore: NodePositionsStore = parsed.data.reset
      ? {
          campus: { ...DEFAULT_NODE_POSITIONS.campus },
          explore: { ...DEFAULT_NODE_POSITIONS.explore },
          real: { ...DEFAULT_NODE_POSITIONS.real },
        }
      : await (async () => {
          const current = await readStore();
          return {
            campus: { ...current.campus, ...(parsed.data.campus ?? {}) },
            explore: { ...current.explore, ...(parsed.data.explore ?? {}) },
            real: { ...current.real, ...(parsed.data.real ?? {}) },
          };
        })();

    await fs.writeFile(
      POSITIONS_FILE,
      JSON.stringify(nextStore, null, 2),
      "utf8"
    );

    return NextResponse.json(nextStore, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save pin positions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
