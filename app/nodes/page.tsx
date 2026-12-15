"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Box,
  Globe,
  Map,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { statusColor } from "@/lib/aqi";
import { DEFAULT_EXPLORE_POSITIONS } from "@/lib/node-positions";
import {
  useNodeDetail,
  useNodePositions,
  useNodes,
  useSecondsAgo,
} from "@/lib/useLiveData";
import { NodeSlideOverPanel } from "@/components/nodes/NodeSlideOverPanel";

const RealCampusMap = dynamic(() => import("@/components/map/RealCampusMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center rounded-2xl bg-[#eef4fb] text-[12px] font-semibold text-[#64748b]">
      Loading real campus map...
    </div>
  ),
});

function NodesStageWorkspace() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const stageRef = useRef<HTMLDivElement>(null);

  const rawParam = searchParams.get("node");
  const parsedParam = rawParam ? Number(rawParam) : NaN;
  const selectedNodeId =
    Number.isInteger(parsedParam) && parsedParam >= 1 && parsedParam <= 9
      ? parsedParam
      : null;

  const { data: nodesData } = useNodes();
  const { data: positionsData } = useNodePositions();
  const nodes = nodesData?.nodes ?? [];
  const activeNodeId = selectedNodeId ?? nodes[0]?.id ?? null;
  const { data: detailData, isLoading: isDetailLoading } =
    useNodeDetail(activeNodeId);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mapView, setMapView] = useState<"2d" | "3d" | "real">("2d");

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const handleSelectNode = useCallback(
    (nodeId: number | null) => {
      if (nodeId === null) {
        router.replace("/nodes", { scroll: false });
      } else {
        router.replace(`/nodes?node=${nodeId}`, { scroll: false });
      }
    },
    [router]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && selectedNodeId !== null) {
        handleSelectNode(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedNodeId, handleSelectNode]);

  async function toggleFullscreen() {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  }

  const explorePins = positionsData?.explore ?? DEFAULT_EXPLORE_POSITIONS;
  const counts = nodesData?.counts ?? {
    total: nodes.length,
    good: 0,
    moderate: 0,
    poor: 0,
    offline: 0,
  };
  const selectedNode = activeNodeId
    ? nodes.find((n) => n.id === activeNodeId)
    : undefined;
  const secondsAgo = useSecondsAgo(nodesData?.updatedAt);
  const isStale = nodesData ? nodesData.stale : true;

  const counterPills = [
    { label: "Total", value: counts.total, bg: "#ffffff", text: "#0f172a", dot: "#2563eb" },
    { label: "Good", value: counts.good, bg: "#dcfce7", text: "#16a34a", dot: "#22c55e" },
    { label: "Moderate", value: counts.moderate, bg: "#fef9c3", text: "#a16207", dot: "#facc15" },
    { label: "Poor", value: counts.poor, bg: "#fee2e2", text: "#dc2626", dot: "#ef4444" },
    { label: "Offline", value: counts.offline, bg: "#f1f5f9", text: "#64748b", dot: "#94a3b8" },
  ];

  const STATUS_BADGE: Record<string, { bg: string; text: string }> = {
    Good: { bg: "#dcfce7", text: "#15803d" },
    Moderate: { bg: "#fef9c3", text: "#a16207" },
    Poor: { bg: "#fee2e2", text: "#dc2626" },
    Offline: { bg: "#f1f5f9", text: "#64748b" },
  };

  return (
    <main className="h-screen overflow-hidden bg-[radial-gradient(ellipse_at_top,_#ffffff_0%,_#f5f9fd_58%,_#ebf2f9_100%)] p-3 sm:p-4">
      <div
        ref={stageRef}
        className="relative flex h-full w-full flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white/60 p-3 shadow-[0_8px_32px_rgba(15,23,42,0.04)] backdrop-blur-sm"
      >
        {/* Top Bar */}
        <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/95 px-3.5 text-[12.5px] font-semibold text-[#0f172a] shadow-2xs transition-colors hover:bg-white"
            >
              <ArrowLeft size={14} />
              <span>Dashboard</span>
            </Link>

            <div className="flex h-9 items-center gap-1 rounded-full border border-slate-200/80 bg-white/95 p-1 shadow-2xs">
              <button
                type="button"
                onClick={() => setMapView("2d")}
                className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold transition-colors ${
                  mapView === "2d"
                    ? "bg-[#2563eb] text-white"
                    : "text-[#475569] hover:bg-slate-100"
                }`}
              >
                <Map size={13} />
                <span>2D Map</span>
              </button>
              <button
                type="button"
                onClick={() => setMapView("3d")}
                className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold transition-colors ${
                  mapView === "3d"
                    ? "bg-[#2563eb] text-white"
                    : "text-[#475569] hover:bg-slate-100"
                }`}
              >
                <Box size={13} />
                <span>3D Model</span>
              </button>
              <button
                type="button"
                onClick={() => setMapView("real")}
                className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold transition-colors ${
                  mapView === "real"
                    ? "bg-[#2563eb] text-white"
                    : "text-[#475569] hover:bg-slate-100"
                }`}
              >
                <Globe size={13} />
                <span>Real Map</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/95 px-3 py-1 shadow-2xs md:flex">
              {counterPills.map((pill) => (
                <span
                  key={pill.label}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold"
                  style={{ backgroundColor: pill.bg, color: pill.text }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: pill.dot }}
                  />
                  <span>{pill.label}</span>
                  <span>{pill.value}</span>
                </span>
              ))}
              <span className="ml-1 inline-flex items-center gap-1.5 border-l border-slate-200 pl-2 text-[11px] font-semibold text-[#475569]">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isStale ? "bg-[#94a3b8]" : "bg-[#22c55e]"
                  }`}
                />
                <span>
                  {!nodesData
                    ? "Connecting..."
                    : isStale
                      ? "Offline"
                      : `${secondsAgo ?? 0}s ago`}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/80 bg-white/95 text-[#334155] shadow-2xs hover:bg-white"
            >
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
          </div>
        </div>

        {/* Main Workspace: Left = Interactive Map, Right = Node Data */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
          {/* Left Side: Map Area */}
          <div className="flex min-h-0 flex-col gap-2.5 lg:col-span-8">
            <div className="relative min-h-[280px] flex-1 overflow-hidden rounded-2xl border border-slate-200/80 bg-[#f6f9fd]">
              {mapView === "real" ? (
                <RealCampusMap
                  nodes={nodes}
                  selectedNodeId={activeNodeId}
                  onSelectNode={(id) => handleSelectNode(id)}
                />
              ) : (
                <>
                  <iframe
                    src={`/kiet-explore.html?clean=1&mode=${mapView}`}
                    title="KIET Campus Map"
                    className="h-full w-full border-0"
                  />

                  {/* Live Sensor Pins Overlay */}
                  <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                    {nodes.map((node) => {
                      const pos =
                        explorePins[String(node.id)] ??
                        node.mapPosition ?? { x: node.x, y: node.y };
                      const color = statusColor(node.status);
                      const isOffline = node.status === "Offline";
                      const isSelected = activeNodeId === node.id;
                      const badge =
                        STATUS_BADGE[node.status] ?? STATUS_BADGE.Offline;

                      return (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => handleSelectNode(node.id)}
                          className={`pointer-events-auto group/pin absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-150 hover:z-30 hover:-translate-y-[54%] ${
                            isSelected ? "z-30 scale-105" : "z-10"
                          }`}
                          style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                          aria-label={`${node.name} ${node.location}, ${
                            isOffline ? "Offline" : `AQI ${node.aqi ?? "—"}`
                          }`}
                        >
                          <span className="flex flex-col items-center">
                            <span
                              className={`block min-w-[104px] rounded-xl border bg-white/94 px-2.5 py-1.5 text-left shadow-[0_8px_22px_rgba(15,23,42,0.10)] backdrop-blur-md transition-all group-hover/pin:border-[#93c5fd] ${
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
                                  className="rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums"
                                  style={{
                                    backgroundColor: badge.bg,
                                    color: badge.text,
                                  }}
                                >
                                  {isOffline ? "Off" : node.aqi ?? "—"}
                                </span>
                              </span>
                              <span className="mt-1 block truncate text-[11px] font-bold leading-none text-[#0f172a]">
                                {node.location}
                              </span>
                            </span>
                            <span className="h-2 w-[1.5px] bg-gradient-to-b from-slate-400/70 to-transparent" />
                            <span
                              className="h-2.5 w-2.5 rounded-full border-2 border-white shadow-sm"
                              style={{ backgroundColor: color }}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            {/* Bottom Quick Node Chips under Map */}
            <div className="flex shrink-0 items-center justify-center">
              <div className="flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full border border-slate-200/80 bg-white/95 px-2.5 py-1.5 shadow-2xs">
                {nodes.map((node) => {
                  const isSelected = activeNodeId === node.id;
                  const color = statusColor(node.status);
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => handleSelectNode(node.id)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        isSelected
                          ? "bg-[#2563eb] text-white"
                          : "bg-[#f8fafc] text-[#334155] hover:bg-slate-200/70"
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: isSelected ? "#ffffff" : color,
                        }}
                      />
                      <span>N{node.id}</span>
                      <span className="font-bold tabular-nums">
                        {node.status === "Offline" ? "Off" : node.aqi ?? "—"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Side: Dedicated Node Data Panel */}
          <div className="min-h-0 lg:col-span-4">
            <NodeSlideOverPanel
              inline
              node={selectedNode}
              detail={detailData}
              isLoading={isDetailLoading}
              onClose={() => handleSelectNode(null)}
            />
          </div>
        </div>
      </div>
    </main>
  );
}

export default function NodesPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[calc(100vh-68px)] bg-[#f7f9fc] px-5 py-3">
          <div className="mx-auto aspect-video w-full max-w-[1600px] animate-pulse rounded-3xl bg-[#eef4fb]" />
        </main>
      }
    >
      <NodesStageWorkspace />
    </Suspense>
  );
}
