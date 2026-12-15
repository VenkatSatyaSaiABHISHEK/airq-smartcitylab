"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Cpu,
  Crosshair,
  Globe,
  ImagePlus,
  KeyRound,
  Lock,
  LogOut,
  Map,
  Radio,
  RotateCcw,
  Save,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { statusColor } from "@/lib/aqi";
import type { KtopEnvNode } from "@/lib/admin-env";
import {
  DEFAULT_NODE_POSITIONS,
  type NodePositionsStore,
  type PinMap,
} from "@/lib/node-positions";
import { useNodePositions, useNodes } from "@/lib/useLiveData";

const RealCampusMap = dynamic(() => import("@/components/map/RealCampusMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center rounded-2xl bg-[#eef4fb] text-[12px] font-semibold text-[#64748b]">
      Loading real campus map...
    </div>
  ),
});

type TargetView = "campus" | "explore" | "real";

export default function KsclAdminPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [ktopNodes, setKtopNodes] = useState<KtopEnvNode[]>([]);
  const [adminPinCount, setAdminPinCount] = useState(1);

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

  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoMessage, setPhotoMessage] = useState<string | null>(null);
  const [photoVersion, setPhotoVersion] = useState(0);

  const canvasRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/admin/auth", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { authenticated?: boolean }) => {
        setAuthenticated(Boolean(d.authenticated));
      })
      .catch(() => setAuthenticated(false))
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    fetch("/api/admin/env-nodes", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ktopNodes?: KtopEnvNode[]; adminPinCount?: number } | null) => {
        if (d?.ktopNodes) setKtopNodes(d.ktopNodes);
        if (d?.adminPinCount) setAdminPinCount(d.adminPinCount);
      })
      .catch(() => {});
  }, [authenticated]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pinInput }),
      });
      if (!res.ok) {
        setAuthError("Incorrect admin PIN");
        return;
      }
      setAuthenticated(true);
      setPinInput("");
    } catch {
      setAuthError("Unable to verify PIN");
    } finally {
      setIsLoggingIn(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthenticated(false);
  }

  const activeDraft = draft ?? savedStore ?? DEFAULT_NODE_POSITIONS;
  const hasUnsavedChanges = draft !== null;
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
    if (activeView === "real") return;
    const coord = computePercentCoord(e.clientX, e.clientY);
    if (!coord) return;
    const base = draft ?? savedStore ?? DEFAULT_NODE_POSITIONS;
    setDraft({
      ...base,
      [activeView]: {
        ...base[activeView],
        [String(selectedNodeId)]: coord,
      },
    });
    setSaveMessage(null);
  }

  function handleRealMapClick(lat: number, lng: number) {
    const base = draft ?? savedStore ?? DEFAULT_NODE_POSITIONS;
    setDraft({
      ...base,
      real: {
        ...base.real,
        [String(selectedNodeId)]: { lat, lng },
      },
    });
    setSaveMessage(null);
  }

  function handleCanvasMove(e: React.MouseEvent<HTMLDivElement>) {
    if (activeView === "real") return;
    setHoverCoord(computePercentCoord(e.clientX, e.clientY));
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
      setSaveMessage("Saved to Main, Nodes 2D & Real Map");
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

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoUploading(true);
    setPhotoMessage(null);
    try {
      const fd = new FormData();
      fd.append("nodeId", String(selectedNodeId));
      fd.append("file", file);
      const res = await fetch("/api/admin/node-photo", {
        method: "POST",
        body: fd,
      });
      if (!res.ok) throw new Error("Upload failed");
      setPhotoVersion((v) => v + 1);
      setPhotoMessage(`Saved photo for Node ${selectedNodeId}`);
    } catch {
      setPhotoMessage("Photo upload failed");
    } finally {
      setPhotoUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_#ffffff_0%,_#f5f8fc_55%,_#ebf1f8_100%)]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2563eb] border-t-transparent" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_#ffffff_0%,_#f5f8fc_55%,_#ebf1f8_100%)] p-6">
        <div className="card w-full max-w-[400px] p-7">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eff6ff] text-[#2563eb]">
            <Lock size={22} />
          </div>
          <h1 className="text-[24px] font-bold tracking-tight text-[#0f172a]">
            KSCL Admin Access
          </h1>
          <p className="mt-1 text-[13px] text-[#64748b]">
            Enter your admin PIN from <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px]">.env</code> to manage sensor pins, photos, and KTOP nodes.
          </p>

          <form onSubmit={handleLogin} className="mt-5 space-y-3.5">
            <div>
              <label
                htmlFor="admin-pin"
                className="mb-1.5 block text-[12px] font-semibold text-[#334155]"
              >
                Admin PIN
              </label>
              <div className="relative">
                <KeyRound
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94a3b8]"
                />
                <input
                  id="admin-pin"
                  type="password"
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Enter PIN"
                  required
                  autoFocus
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-[14px] font-semibold tracking-widest text-[#0f172a] outline-none focus:border-[#2563eb] focus:ring-2 focus:ring-[#2563eb]/20"
                />
              </div>
            </div>

            {authError && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-[12px] font-semibold text-red-600">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoggingIn}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#2563eb] text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-[#1d4ed8] disabled:opacity-60"
            >
              <ShieldCheck size={16} />
              <span>{isLoggingIn ? "Verifying..." : "Unlock Admin"}</span>
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#64748b] hover:text-[#0f172a]"
            >
              <ArrowLeft size={13} />
              <span>Back to Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const current2DPins: PinMap =
    activeView === "campus" ? activeDraft.campus : activeDraft.explore;

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#ffffff_0%,_#f5f8fc_55%,_#ebf1f8_100%)] text-[#0f172a] xl:h-screen xl:overflow-hidden">
      <div className="mx-auto flex h-full max-w-[1600px] flex-col gap-3.5 px-5 py-4 sm:px-7">
        {/* Top Admin Header */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/"
              className="card inline-flex h-10 items-center gap-1.5 px-3.5 text-[12.5px] font-semibold text-[#0f172a] hover:bg-white"
            >
              <ArrowLeft size={14} />
              <span>Dashboard</span>
            </Link>
            <Link
              href="/nodes"
              className="card inline-flex h-10 items-center gap-1.5 px-3.5 text-[12.5px] font-semibold text-[#334155] hover:bg-white"
            >
              <Radio size={14} className="text-[#2563eb]" />
              <span>Nodes</span>
            </Link>
            <div className="ml-1">
              <div className="flex items-center gap-2">
                <h1 className="text-[19px] font-bold tracking-tight">
                  KSCL Admin Studio
                </h1>
                <span className="rounded-full bg-[#dcfce7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803d]">
                  {adminPinCount} PIN{adminPinCount > 1 ? "s" : ""} ·{" "}
                  {ktopNodes.length} KTOP ENV
                </span>
              </div>
              <p className="text-[11.5px] text-[#64748b]">
                Manage ENV-detected KTOP sensors, node photos, and map pins across Main, 2D, and Real Map
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Map Target Switcher */}
            <div className="card flex h-10 items-center gap-1 p-1">
              <button
                type="button"
                onClick={() => setActiveView("campus")}
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold transition-colors ${
                  activeView === "campus"
                    ? "bg-[#2563eb] text-white"
                    : "text-[#475569] hover:bg-slate-100"
                }`}
              >
                <Map size={13} />
                <span>Main Campus</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView("explore")}
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold transition-colors ${
                  activeView === "explore"
                    ? "bg-[#2563eb] text-white"
                    : "text-[#475569] hover:bg-slate-100"
                }`}
              >
                <Radio size={13} />
                <span>Nodes 2D</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView("real")}
                className={`inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold transition-colors ${
                  activeView === "real"
                    ? "bg-[#2563eb] text-white"
                    : "text-[#475569] hover:bg-slate-100"
                }`}
              >
                <Globe size={13} />
                <span>Real Map</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={isSaving}
              className="card inline-flex h-10 items-center gap-1.5 px-3 text-[12px] font-semibold text-[#475569] hover:bg-white disabled:opacity-50"
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-[#2563eb] px-4 text-[12.5px] font-semibold text-white shadow-sm hover:bg-[#1d4ed8] disabled:opacity-60"
            >
              {saveMessage && !hasUnsavedChanges ? (
                <Check size={14} />
              ) : (
                <Save size={14} />
              )}
              <span>{isSaving ? "Saving..." : "Save Pins"}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Lock Admin"
              className="card inline-flex h-10 w-10 items-center justify-center text-[#64748b] hover:bg-white hover:text-red-600"
            >
              <LogOut size={15} />
            </button>
          </div>
        </header>

        {/* Main Admin Workspace */}
        <div className="grid min-h-0 flex-1 grid-cols-12 gap-3.5">
          {/* Left Sidebar: ENV KTOP Detector + Node Picker + Photo Upload */}
          <aside className="col-span-12 flex min-h-0 flex-col gap-3 xl:col-span-4">
            {/* Detected ENV Sensors */}
            <div className="card shrink-0 p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                  <Cpu size={13} className="text-[#2563eb]" />
                  <span>ENV Detected Sensors</span>
                </span>
                <span className="text-[11px] font-semibold text-[#16a34a]">
                  Auto-parsed
                </span>
              </div>
              {ktopNodes.length === 0 ? (
                <p className="text-[12px] text-[#64748b]">
                  No KTOP_READ_API_KEY / KTOP_NODE_NUMBER found in .env.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {ktopNodes.map((k) => (
                    <button
                      key={k.envSuffix}
                      type="button"
                      onClick={() => k.nodeId && setSelectedNodeId(k.nodeId)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-[12px] transition-colors ${
                        k.nodeId === selectedNodeId
                          ? "border-[#2563eb] bg-[#eff6ff]"
                          : "border-slate-200/80 bg-white/80 hover:bg-white"
                      }`}
                    >
                      <div>
                        <div className="font-bold text-[#0f172a]">
                          {k.rawNodeNumber} → Node {k.nodeId ?? "?"}
                        </div>
                        <div className="text-[10.5px] text-[#64748b]">
                          {k.keyEnvName}: {k.maskedApiKey}
                        </div>
                      </div>
                      <span className="rounded-full bg-[#dcfce7] px-2 py-0.5 text-[10px] font-bold text-[#15803d]">
                        Active
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Node List */}
            <div className="card flex min-h-0 flex-1 flex-col p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                  Pin & Photo Target ({nodes.length} Nodes)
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
                  const coordLabel =
                    activeView === "real"
                      ? (() => {
                          const r = activeDraft.real[String(node.id)];
                          return r
                            ? `${r.lat.toFixed(5)}°, ${r.lng.toFixed(5)}°`
                            : "Not pinned";
                        })()
                      : (() => {
                          const c = current2DPins[String(node.id)];
                          return c
                            ? `X ${c.x.toFixed(1)}% · Y ${c.y.toFixed(1)}%`
                            : "Default";
                        })();

                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelectedNodeId(node.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-all ${
                        isSelected
                          ? "border-[#2563eb] bg-[#eff6ff]"
                          : "border-slate-200/70 bg-white/75 hover:bg-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          <span className="text-[12.5px] font-bold text-[#0f172a]">
                            Node {node.id}
                          </span>
                          <span className="truncate text-[11.5px] text-[#64748b]">
                            · {node.location}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-[#64748b] tabular-nums">
                          {coordLabel}
                        </div>
                      </div>
                      <span className="ml-2 text-[12.5px] font-bold text-[#0f172a] tabular-nums">
                        {node.status === "Offline" ? "Off" : node.aqi ?? "—"}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Photo Upload for Selected Node */}
              <div className="mt-3 shrink-0 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[12px] font-bold text-[#0f172a]">
                      Node {selectedNodeId} Photo
                      {selectedNode ? ` · ${selectedNode.location}` : ""}
                    </div>
                    <div className="text-[10.5px] text-[#64748b]">
                      Saves to /public/nodes/node-{selectedNodeId}.jpg
                    </div>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={photoUploading}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#0f172a] px-3 text-[11.5px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <ImagePlus size={13} />
                    <span>{photoUploading ? "Uploading..." : "Upload Photo"}</span>
                  </button>
                </div>
                {photoMessage && (
                  <p className="mt-1.5 text-[11px] font-semibold text-[#16a34a]">
                    {photoMessage}
                  </p>
                )}
                <div className="mt-2 h-16 overflow-hidden rounded-lg border border-slate-200/80 bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/nodes/node-${selectedNodeId}.jpg?v=${photoVersion}`}
                    alt={`Node ${selectedNodeId}`}
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                    onLoad={(e) => {
                      e.currentTarget.style.display = "block";
                    }}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>
          </aside>

          {/* Right Interactive Pin Canvas */}
          <section className="card relative col-span-12 flex min-h-[420px] flex-col overflow-hidden p-4 xl:col-span-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-[12px] font-semibold text-[#334155]">
                <Crosshair size={14} className="text-[#2563eb]" />
                <span>
                  Click anywhere on{" "}
                  <strong className="text-[#0f172a]">
                    {activeView === "campus"
                      ? "Main Campus"
                      : activeView === "explore"
                        ? "Nodes 2D"
                        : "Real Map"}
                  </strong>{" "}
                  to pin{" "}
                  <strong className="text-[#2563eb]">
                    Node {selectedNodeId}
                    {selectedNode ? ` (${selectedNode.location})` : ""}
                  </strong>
                </span>
              </div>
              {activeView !== "real" && hoverCoord && (
                <div className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-[#64748b] tabular-nums">
                  X {hoverCoord.x.toFixed(1)}% · Y {hoverCoord.y.toFixed(1)}%
                </div>
              )}
            </div>

            <div className="relative flex flex-1 items-center justify-center overflow-hidden rounded-2xl border border-slate-200/70 bg-[#f6f9fd]">
              {activeView === "real" ? (
                <RealCampusMap
                  nodes={nodes}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={(id) => setSelectedNodeId(id)}
                  draftRealPins={activeDraft.real}
                  onMapClick={handleRealMapClick}
                />
              ) : (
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

                  {nodes.map((node) => {
                    const pos = current2DPins[String(node.id)] ?? {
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
                            <span className="whitespace-nowrap text-[11px] font-bold text-[#0f172a]">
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
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
