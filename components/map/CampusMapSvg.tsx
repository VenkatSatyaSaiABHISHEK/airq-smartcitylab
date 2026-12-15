"use client";

import { getAqiStatus, statusColor } from "@/lib/aqi";
import { DEFAULT_CAMPUS_POSITIONS } from "@/lib/node-positions";
import { useNodePositions, useNodes } from "@/lib/useLiveData";

const STATUS_BADGE_STYLE: Record<string, { bg: string; text: string }> = {
  Good: { bg: "#dcfce7", text: "#15803d" },
  Moderate: { bg: "#fef9c3", text: "#a16207" },
  Poor: { bg: "#fee2e2", text: "#dc2626" },
  Offline: { bg: "#f1f5f9", text: "#64748b" },
};

const KIET_NODE_POSITIONS: Record<number, { x: number; y: number }> = {
  1: { x: 8, y: 58 },
  2: { x: 28, y: 28 },
  3: { x: 56, y: 24 },
  4: { x: 76, y: 34 },
  5: { x: 20, y: 84 },
  6: { x: 88, y: 58 },
  7: { x: 43, y: 66 },
  8: { x: 56, y: 48 },
  9: { x: 78, y: 84 },
};

const LABEL_OFFSETS: Record<number, { dx: number; dy: number }> = {
  1: { dx: -58, dy: 0 },
  2: { dx: -58, dy: 0 },
  3: { dx: -58, dy: 0 },
  4: { dx: -58, dy: 0 },
  5: { dx: -58, dy: 0 },
  6: { dx: -58, dy: 0 },
  7: { dx: -58, dy: 0 },
  8: { dx: -58, dy: 0 },
  9: { dx: -58, dy: 0 },
};

type CampusMapSvgProps = {
  selectedNodeId?: number | null;
  onSelectNode?: (nodeId: number | null) => void;
  dimmedExceptNodeId?: number;
  seamless?: boolean;
};

export default function CampusMapSvg({
  selectedNodeId,
  onSelectNode,
  dimmedExceptNodeId,
  seamless = false,
}: CampusMapSvgProps) {
  const { data } = useNodes();
  const { data: positionsData } = useNodePositions();
  const nodes = data?.nodes ?? [];
  const campusPins = positionsData?.campus ?? DEFAULT_CAMPUS_POSITIONS;

  return (
    <div
      className={`relative mx-auto w-[92%] max-w-[1340px] h-full min-h-[280px] overflow-visible rounded-[24px] ${
        seamless ? "bg-transparent" : "bg-[#f2f6fb]"
      }`}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[24px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/campus-kiet.jpg"
          alt="KIET campus sensor map"
          className="h-full w-full object-cover object-[50%_62%] brightness-[1.02] contrast-[1.02] mix-blend-multiply select-none"
          draggable={false}
        />
      </div>
      {nodes.map((node) => {
        const pos =
          campusPins[String(node.id)] ??
          KIET_NODE_POSITIONS[node.id] ??
          node.mapPosition ?? { x: node.x, y: node.y };
        const offset = LABEL_OFFSETS[node.id] ?? { dx: -58, dy: 0 };
        const status = node.status ?? getAqiStatus(node.aqi ?? 0);
        const color = statusColor(status);
        const isOffline = status === "Offline";
        const isSelected = selectedNodeId === node.id;
        const isDimmed =
          dimmedExceptNodeId !== undefined && dimmedExceptNodeId !== node.id;

        const badgeStyle = STATUS_BADGE_STYLE[status] ?? STATUS_BADGE_STYLE.Offline;

        return (
          <button
            key={node.id}
            type="button"
            onClick={
              onSelectNode
                ? (e) => {
                    e.stopPropagation();
                    onSelectNode(node.id);
                  }
                : undefined
            }
            aria-label={`${node.name} ${node.location}, ${
              isOffline ? "Offline" : `AQI ${node.aqi ?? "—"}`
            }`}
            aria-pressed={onSelectNode ? isSelected : undefined}
            className={`group/tower absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-200 hover:z-30 hover:-translate-y-[54%] ${
              onSelectNode ? "cursor-pointer" : ""
            } ${isSelected || dimmedExceptNodeId === node.id ? "z-30 scale-105" : "z-10"} ${
              isDimmed ? "opacity-45 hover:opacity-95" : ""
            }`}
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
          >
            {/* Floating glass card above pin */}
            <span
              className="pointer-events-auto absolute bottom-3 left-1/2 flex -translate-x-1/2 flex-col items-center"
              style={{ marginLeft: offset.dx + 58, marginBottom: -offset.dy }}
            >
              <span
                className={`block min-w-[108px] rounded-xl border bg-white/94 px-2.5 py-1.5 text-left shadow-[0_8px_22px_rgba(15,23,42,0.09),0_1px_3px_rgba(15,23,42,0.05)] backdrop-blur-md transition-all duration-200 group-hover/tower:border-[#93c5fd] group-hover/tower:bg-white group-hover/tower:shadow-[0_12px_28px_rgba(37,99,235,0.14)] ${
                  isSelected
                    ? "border-[#2563eb] ring-2 ring-[#2563eb]/30"
                    : "border-white/90"
                }`}
              >
                <span className="flex items-center justify-between gap-2 leading-none">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <span className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-[0.04em] text-[#64748b]">
                      Node {node.id}
                    </span>
                  </span>
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-none tabular-nums"
                    style={{
                      backgroundColor: badgeStyle.bg,
                      color: badgeStyle.text,
                    }}
                  >
                    {isOffline ? "Off" : node.aqi ?? "—"}
                  </span>
                </span>
                <span className="mt-1 block truncate text-[11.5px] font-bold leading-none text-[#0f172a]">
                  {node.location}
                </span>
              </span>
              <span
                className={`h-3 w-[1.5px] bg-gradient-to-b ${
                  isSelected
                    ? "from-[#2563eb] to-[#2563eb]/20"
                    : "from-slate-400/70 to-transparent"
                }`}
              />
            </span>

            {/* Steady anchor pin on the campus (no blinking) */}
            <span className="relative flex h-4 w-4 items-center justify-center">
              <span
                className="absolute h-6 w-6 rounded-full opacity-25"
                style={{ backgroundColor: color }}
              />
              <span
                className="relative h-3 w-3 rounded-full border-2 border-white shadow-[0_2px_6px_rgba(15,23,42,0.28)]"
                style={{ backgroundColor: color }}
              />
            </span>
          </button>
        );
      })}
    </div>
  );
}
