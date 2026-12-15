"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Crosshair,
  MapPin,
  Radio,
  RotateCcw,
  Save,
} from "lucide-react";
import { useRef, useState } from "react";
import { statusColor } from "@/lib/aqi";
import {
  DEFAULT_NODE_POSITIONS,
  type NodePositionsStore,
  type PinMap,
} from "@/lib/node-positions";
import { useNodePositions, useNodes } from "@/lib/useLiveData";

type TargetView = "campus" | "explore";

export default function PinStudioPage() {
  const { data: nodesData } = useNodes();
  const { data: savedStore, mutate } = useNodePositions();
  const nodes = nodesData?.nodes ?? [];

  const [activeView, setActiveView] = useState<TargetView>("campus");
  const [selectedNodeId, setSelectedNodeId] = useState<number>(1);
  const [draft, setDraft] = useState<NodePositionsStore | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [hoverCoord, setHoverCoord] = useState<{ x: number; y: number } | null>(
    null
  );

  const canvasRef = useRef<HTMLDivElement>(null);

  const activeDraft = draft ?? savedStore ?? DEFAULT_NODE_POSITIONS;
  const hasUnsavedChanges = draft !== null;
  const currentPins: PinMap = activeDraft[activeView];
  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];

  function computePercentCoord(clientX: number, clientY: number) {
    const el = canvasRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = Math.min(98, Math.max(2, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.min(96, Math.max(4, ((clientY - rect.top) / rect.height) * 100));
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
    };
  }

  function handleCanvasClick(e: React.MouseEvent<HTMLDivElement>) {
    const coord = computePercentCoord(e.clientX, e.clientY);
    if (!coord) return;
    const targetId = selectedNode?.id ?? selectedNodeId;
    const base = draft ?? savedStore ?? DEFAULT_NODE_POSITIONS;
    setDraft({
      ...base,
      [activeView]: {
        ...base[activeView],
        [String(targetId)]: coord,
      },
    });
    setSaveMessage(null);
  }

  function handleCanvasMove(e: React.MouseEvent<HTMLDivElement>) {
    const coord = computePercentCoord(e.clientX, e.clientY);
    setHoverCoord(coord);
  }

  async function handleSave() {
    setIsSaving(true);
    setSaveMessage(null);
    try {
      const res = await fetch("/api/nodes/positions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(activeDraft),
      });
      if (!res.ok) throw new Error("Save failed");
      const updated = (await res.json()) as NodePositionsStore;
      await mutate(updated, false);
      setDraft(null);
      setSaveMessage("Saved to campus & nodes views");
    } catch {
      setSaveMessage("Failed to save positions");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleResetDefaults() {
    setIsSaving(true);
    setSaveMessage(null);
    try {
      const res = await fetch("/api/nodes/positions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reset: true }),
      });
      if (!res.ok) throw new Error("Reset failed");
      const updated = (await res.json()) as NodePositionsStore;
      await mutate(updated, false);
      setDraft(null);
      setSaveMessage("Reset to default positions");
    } catch {
      setSaveMessage("Failed to reset positions");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#ffffff_0%,_#f5f8fc_55%,_#ebf1f8_100%)] text-[#0f172a] xl:h-screen xl:overflow-hidden">
      <div className="mx-auto flex h-full max-w-[1600px] flex-col gap-4 px-5 py-4 sm:px-8">
        {/* Top Studio Bar */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/"
              className="card inline-flex h-10 items-center gap-1.5 px-3.5 text-[13px] font-semibold text-[#0f172a] hover:bg-white"
            >
              <ArrowLeft size={15} />
              <span>Dashboard</span>
            </Link>
            <Link
              href="/nodes"
              className="card inline-flex h-10 items-center gap-1.5 px-3.5 text-[13px] font-semibold text-[#334155] hover:bg-white"
            >
              <Radio size={14} className="text-[#2563eb]" />
              <span>Nodes 3D</span>
            </Link>
            <div className="ml-1">
              <h1 className="text-[20px] font-bold leading-tight tracking-tight">
                Campus Pin Studio
              </h1>
              <p className="text-[12px] text-[#64748b]">
                Select a node and click anywhere on the campus to pin its live location
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Target View Switcher */}
            <div className="card flex h-10 items-center gap-1 p-1">
              <button
                type="button"
                onClick={() => setActiveView("campus")}
                className={`h-8 rounded-xl px-3 text-[12px] font-semibold transition-colors ${
                  activeView === "campus"
                    ? "bg-[#2563eb] text-white"
                    : "text-[#475569] hover:bg-slate-100"
                }`}
              >
                Main Page (Campus Image)
              </button>
              <button
                type="button"
                onClick={() => setActiveView("explore")}
                className={`h-8 rounded-xl px-3 text-[12px] font-semibold transition-colors ${
                  activeView === "explore"
                    ? "bg-[#2563eb] text-white"
                    : "text-[#475569] hover:bg-slate-100"
                }`}
              >
                Nodes Page (3D Explorer)
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={isSaving}
              className="card inline-flex h-10 items-center gap-1.5 px-3.5 text-[12px] font-semibold text-[#475569] hover:bg-white disabled:opacity-50"
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-[#2563eb] px-4 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-[#1d4ed8] disabled:opacity-60"
            >
              {saveMessage && !hasUnsavedChanges ? (
                <Check size={15} />
              ) : (
                <Save size={15} />
              )}
              <span>{isSaving ? "Saving..." : "Save Pins"}</span>
            </button>
          </div>
        </header>

        {/* Studio Workspace */}
        <div className="grid min-h-0 flex-1 grid-cols-12 gap-4">
          {/* Left Node List & Live Sensor Info */}
          <aside className="card col-span-12 flex min-h-0 flex-col p-3.5 xl:col-span-3">
            <div className="mb-2.5 flex items-center justify-between px-1">
              <span className="text-[12px] font-bold uppercase tracking-wider text-[#64748b]">
                Sensor Nodes ({nodes.length})
              </span>
              {saveMessage && (
                <span className="text-[11px] font-semibold text-[#16a34a]">
                  {saveMessage}
                </span>
              )}
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
              {nodes.map((node) => {
                const isSelected = node.id === selectedNodeId;
                const color = statusColor(node.status);
                const coord = currentPins[String(node.id)] ?? {
                  x: node.x,
                  y: node.y,
                };
                const isOffline = node.status === "Offline";

                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelectedNodeId(node.id)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left transition-all ${
                      isSelected
                        ? "border-[#2563eb] bg-[#eff6ff] shadow-2xs"
                        : "border-slate-200/70 bg-white/70 hover:bg-white"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <span className="text-[13px] font-bold text-[#0f172a]">
                          Node {node.id}
                        </span>
                        <span className="truncate text-[12px] font-medium text-[#64748b]">
                          · {node.location}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-[#64748b] tabular-nums">
                        <span>
                          X: {coord.x.toFixed(1)}% · Y: {coord.y.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div className="ml-2 shrink-0 text-right">
                      <div className="text-[14px] font-bold text-[#0f172a] tabular-nums">
                        {isOffline ? "Off" : node.aqi ?? "—"}
                      </div>
                      <div className="text-[10px] font-semibold text-[#94a3b8]">
                        {isOffline ? "Offline" : "AQI"}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedNode && (
              <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-[12px]">
                <div className="flex items-center justify-between font-bold text-[#0f172a]">
                  <span>
                    Selected: Node {selectedNode.id} ({selectedNode.location})
                  </span>
                  <MapPin size={14} className="text-[#2563eb]" />
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-2 text-[11px] text-[#475569] tabular-nums">
                  <div>PM2.5: {selectedNode.pm25 ?? "—"}</div>
                  <div>Temp: {selectedNode.temperature ?? "—"}°C</div>
                  <div>CO₂: {selectedNode.co2 ?? "—"}</div>
                </div>
              </div>
            )}
          </aside>

          {/* Right Interactive ThingLink Canvas */}
          <section className="card relative col-span-12 flex min-h-[420px] flex-col overflow-hidden p-4 xl:col-span-9">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-[12px] font-semibold text-[#334155]">
                <Crosshair size={14} className="text-[#2563eb]" />
                <span>
                  Click anywhere on the map to pin{" "}
                  <strong className="text-[#0f172a]">
                    Node {selectedNodeId}
                    {selectedNode ? ` (${selectedNode.location})` : ""}
                  </strong>
                </span>
              </div>
              {hoverCoord && (
                <div className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-[#64748b] tabular-nums">
                  Cursor: X {hoverCoord.x.toFixed(1)}% · Y{" "}
                  {hoverCoord.y.toFixed(1)}%
                </div>
              )}
            </div>

            <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-2xl border border-slate-200/70 bg-[#f6f9fd]">
              <div
                ref={canvasRef}
                onClick={handleCanvasClick}
                onMouseMove={handleCanvasMove}
                onMouseLeave={() => setHoverCoord(null)}
                className={`relative cursor-crosshair select-none ${
                  activeView === "campus"
                    ? "aspect-[3/1] w-full max-w-[1140px]"
                    : "h-full w-full"
                }`}
              >
                {activeView === "campus" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src="/campus-kiet.jpg"
                    alt="KIET Campus Map for Pinning"
                    className="pointer-events-none h-full w-full object-cover object-[50%_60%] brightness-[1.02] contrast-[1.02] mix-blend-multiply"
                    draggable={false}
                  />
                ) : (
                  <iframe
                    src="/kiet-explore.html?clean=1&mode=2d"
                    title="KIET 2D Campus Preview"
                    className="pointer-events-none h-full w-full border-0"
                  />
                )}

                {/* Live Pinned Nodes Preview */}
                {nodes.map((node) => {
                  const pos = currentPins[String(node.id)] ?? {
                    x: node.x,
                    y: node.y,
                  };
                  const color = statusColor(node.status);
                  const isSelected = node.id === selectedNodeId;
                  const isOffline = node.status === "Offline";

                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedNodeId(node.id);
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 transition-transform ${
                        isSelected ? "z-30 scale-110" : "z-10 hover:scale-105"
                      }`}
                      style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    >
                      <span
                        className={`block rounded-xl border bg-white/95 px-2.5 py-1.5 text-left shadow-md backdrop-blur-md ${
                          isSelected
                            ? "border-[#2563eb] ring-2 ring-[#2563eb]/35"
                            : "border-slate-200/90"
                        }`}
                      >
                        <span className="flex items-center gap-1.5 leading-none">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          <span className="text-[11px] font-bold text-[#0f172a]">
                            N{node.id}
                          </span>
                          <span className="text-[10px] text-[#64748b]">
                            {node.location}
                          </span>
                        </span>
                        <span className="mt-0.5 block text-[12px] font-bold text-[#0f172a] tabular-nums">
                          {isOffline ? "Offline" : `AQI ${node.aqi ?? "—"}`}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
