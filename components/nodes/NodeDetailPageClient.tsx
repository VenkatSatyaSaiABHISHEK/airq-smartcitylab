"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  Box,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Download,
  Droplets,
  Flame,
  Leaf,
  MapPin,
  Thermometer,
  Wind,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartContainer } from "@/components/ui/ChartContainer";
import { statusColor, type AqiStatus } from "@/lib/aqi";
import { type NodeHistoryPoint } from "@/lib/nodes";
import { useNodeDetail, useNodes, useSecondsAgo } from "@/lib/useLiveData";
import { CountNumber } from "@/components/ui/CountNumber";
import { NodePhoto } from "./NodePhoto";

const CampusMapSvg = dynamic(() => import("@/components/map/CampusMapSvg"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full animate-pulse rounded-2xl bg-[#edf3f8]" />
  ),
});

type ChartMetric = "aqi" | "pm25" | "pm10" | "temperature" | "humidity" | "co2";
type RangeHours = 6 | 12 | 24;

const METRIC_OPTIONS: Array<{
  key: ChartMetric;
  label: string;
  unit: string;
  color: string;
}> = [
  { key: "aqi", label: "AQI", unit: "", color: "#22c55e" },
  { key: "pm25", label: "PM2.5", unit: "µg/m³", color: "#3b82f6" },
  { key: "pm10", label: "PM10", unit: "µg/m³", color: "#8b5cf6" },
  { key: "temperature", label: "Temp", unit: "°C", color: "#f97316" },
  { key: "humidity", label: "Humidity", unit: "%", color: "#0ea5e9" },
  { key: "co2", label: "CO₂", unit: "ppm", color: "#64748b" },
];

const STATUS_BADGES: Record<
  AqiStatus,
  { bg: string; text: string; border: string; message: string }
> = {
  Good: {
    bg: "#dcfce7",
    text: "#16a34a",
    border: "#bfe5c8",
    message: "Minimal impact — air quality is clean across this zone.",
  },
  Satisfactory: {
    bg: "#ecfccb",
    text: "#4d7c0f",
    border: "#bef264",
    message: "Minor breathing discomfort to sensitive people.",
  },
  Moderate: {
    bg: "#fef9c3",
    text: "#a16207",
    border: "#fde047",
    message: "Breathing discomfort to people with lung or heart conditions.",
  },
  Poor: {
    bg: "#ffedd5",
    text: "#c2410c",
    border: "#fdba74",
    message: "Breathing discomfort to most people on prolonged exposure.",
  },
  "Very Poor": {
    bg: "#fee2e2",
    text: "#dc2626",
    border: "#fca5a5",
    message: "Respiratory illness on prolonged exposure; avoid outdoor exertion.",
  },
  Severe: {
    bg: "#fecdd3",
    text: "#991b1b",
    border: "#fda4af",
    message: "Affects healthy people and seriously impacts those with existing diseases.",
  },
  Offline: {
    bg: "#f1f5f9",
    text: "#64748b",
    border: "#cbd5e1",
    message: "Sensor offline — showing last recorded reading.",
  },
};

function formatAxisTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const h = date.getHours();
  const m = date.getMinutes();
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return m === 0 ? `${h12}${suffix}` : `${h12}:${String(m).padStart(2, "0")}${suffix}`;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatNum(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return Number.isInteger(val) ? String(val) : String(Math.round(val * 10) / 10);
}

function TrendDeltaBadge({
  delta,
  unit = "",
}: {
  delta: number | null | undefined;
  unit?: string;
}) {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) {
    return <span className="text-[10px] font-medium text-[#94a3b8]">— vs 1h</span>;
  }
  if (delta === 0) {
    return (
      <span className="text-[10px] font-medium text-[#94a3b8]">0 vs 1h</span>
    );
  }
  const isUp = delta > 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${
        isUp ? "text-[#dc2626]" : "text-[#16a34a]"
      }`}
    >
      {isUp ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
      <span>
        {isUp ? `+${delta}` : delta}
        {unit} vs 1h
      </span>
    </span>
  );
}

const PAGE_SIZE = 10;

export function NodeDetailPageClient({ nodeId }: { nodeId: number }) {
  const { data: nodesData } = useNodes();
  const {
    data: detailData,
    error: detailError,
    isLoading,
  } = useNodeDetail(nodeId);

  const [metric, setMetric] = useState<ChartMetric>("aqi");
  const [rangeHours, setRangeHours] = useState<RangeHours>(24);
  const [page, setPage] = useState(1);

  const allNodes = nodesData?.nodes ?? [];
  const syncedNode = allNodes.find((n) => n.id === nodeId);
  const node = detailData?.node ?? syncedNode;
  const secondsAgo = useSecondsAgo(node?.updatedAt);

  const currentIdx = allNodes.findIndex((n) => n.id === nodeId);
  const prevNodeId =
    allNodes.length > 1 && currentIdx >= 0
      ? allNodes[(currentIdx - 1 + allNodes.length) % allNodes.length].id
      : nodeId;
  const nextNodeId =
    allNodes.length > 1 && currentIdx >= 0
      ? allNodes[(currentIdx + 1) % allNodes.length].id
      : nodeId;

  const fullHistory = useMemo(() => detailData?.history ?? [], [detailData]);

  const rangedHistory = useMemo(() => {
    if (fullHistory.length === 0) return [];
    const lastIso = fullHistory[fullHistory.length - 1]?.createdAt;
    const lastTs = lastIso ? Date.parse(lastIso) : NaN;
    if (Number.isNaN(lastTs)) return fullHistory;
    const cutoff = lastTs - rangeHours * 60 * 60 * 1000;
    const filtered = fullHistory.filter((pt) => {
      const ts = Date.parse(pt.createdAt);
      return !Number.isNaN(ts) && ts >= cutoff;
    });
    return filtered.length > 0 ? filtered : fullHistory;
  }, [fullHistory, rangeHours]);

  const reversedHistory = useMemo(
    () => [...fullHistory].reverse(),
    [fullHistory]
  );
  const totalPages = Math.max(1, Math.ceil(reversedHistory.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedHistory = reversedHistory.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const nodeAlerts = useMemo(() => {
    const items: Array<{
      id: string;
      time: string;
      level: AqiStatus;
      message: string;
    }> = [];

    if (node && (node.status === "Moderate" || node.status === "Poor")) {
      items.push({
        id: "live-current",
        time: node.stale
          ? "Sensor offline"
          : secondsAgo !== null
            ? `${secondsAgo}s ago`
            : "Live",
        level: node.status,
        message: `Live AQI ${node.aqi ?? "—"} — ${
          node.status === "Poor"
            ? "Unhealthy air quality detected."
            : "Elevated particulate levels."
        }`,
      });
    }

    const historicalSpikes = [...fullHistory]
      .reverse()
      .filter((pt) => pt.status === "Moderate" || pt.status === "Poor")
      .slice(0, 6);

    for (const pt of historicalSpikes) {
      items.push({
        id: `hist-${pt.createdAt}`,
        time: formatDateTime(pt.createdAt),
        level: pt.status,
        message: `Recorded AQI ${pt.aqi} (PM2.5: ${pt.pm25 ?? "—"} µg/m³)`,
      });
    }

    return items;
  }, [node, fullHistory, secondsAgo]);

  function downloadCsv() {
    if (!node || fullHistory.length === 0) return;
    const header =
      "Timestamp,Node,Location,AQI,PM2.5,PM10,Temperature,Humidity,CO2,Status";
    const rows = fullHistory.map(
      (pt: NodeHistoryPoint) =>
        `"${pt.createdAt}","${node.name}","${node.location}",${pt.aqi},${pt.pm25 ?? ""},${pt.pm10 ?? ""},${pt.temperature ?? ""},${pt.humidity ?? ""},${pt.co2 ?? ""},${pt.status}`
    );
    const blob = new Blob([[header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `node-${node.id}-${node.location
      .toLowerCase()
      .replace(/\s+/g, "-")}-24h.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (isLoading && !node) {
    return (
      <main className="min-h-[calc(100vh-68px)] bg-[#f7f9fc] px-7 py-6">
        <div className="dashboard-shell mx-auto space-y-5">
          <div className="h-10 w-72 animate-pulse rounded-xl bg-slate-200" />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="aspect-video animate-pulse rounded-3xl bg-slate-200 lg:col-span-7" />
            <div className="h-[320px] animate-pulse rounded-3xl bg-slate-200 lg:col-span-5" />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="kpi-card card animate-pulse bg-slate-100" />
            ))}
          </div>
        </div>
      </main>
    );
  }

  const displayName = node?.name ?? `Node ${nodeId}`;
  const displayLocation = node?.location ?? "";
  const displayDesc = node?.description ?? "";
  const displayPhoto = node?.photo ?? `/nodes/node-${nodeId}.jpg`;
  const displayStatus: AqiStatus = node?.status ?? "Offline";
  const statusTheme = STATUS_BADGES[displayStatus];
  const isOffline = displayStatus === "Offline" || Boolean(node?.stale);
  const stats = detailData?.stats;
  const activeMetricOpt =
    METRIC_OPTIONS.find((m) => m.key === metric) ?? METRIC_OPTIONS[0];
  const chartColor =
    metric === "aqi"
      ? displayStatus === "Moderate"
        ? "#eab308"
        : statusColor(displayStatus)
      : activeMetricOpt.color;

  const kpis = [
    {
      label: "AQI",
      value: node?.aqi ?? null,
      unit: "",
      delta: stats?.trend1h.aqi,
      icon: Leaf,
      tint: "#eaf8ee",
      iconColor: "#22c55e",
    },
    {
      label: "PM2.5",
      value: node?.pm25 ?? null,
      unit: "µg/m³",
      delta: stats?.trend1h.pm25,
      icon: Wind,
      tint: "#eaf1ff",
      iconColor: "#3b82f6",
    },
    {
      label: "PM10",
      value: node?.pm10 ?? null,
      unit: "µg/m³",
      delta: stats?.trend1h.pm10,
      icon: Flame,
      tint: "#f1ecff",
      iconColor: "#8b5cf6",
    },
    {
      label: "Temperature",
      value: node?.temperature ?? null,
      unit: "°C",
      delta: stats?.trend1h.temperature,
      icon: Thermometer,
      tint: "#fff1df",
      iconColor: "#f97316",
    },
    {
      label: "Humidity",
      value: node?.humidity ?? null,
      unit: "%",
      delta: stats?.trend1h.humidity,
      icon: Droplets,
      tint: "#eaf5ff",
      iconColor: "#0ea5e9",
    },
    {
      label: "CO₂",
      value: node?.co2 ?? null,
      unit: "ppm",
      delta: stats?.trend1h.co2,
      icon: Cloud,
      tint: "#edf1f5",
      iconColor: "#64748b",
    },
  ];

  const statusHours = stats?.statusHours ?? { good: 0, moderate: 0, poor: 0 };
  const hoursSum = Math.max(
    1,
    statusHours.good + statusHours.moderate + statusHours.poor
  );

  return (
    <main className="min-h-[calc(100vh-68px)] bg-[#f7f9fc] px-5 py-6 sm:px-7">
      <div className="dashboard-shell mx-auto space-y-5">
        {/* 1. Breadcrumb, Back, Prev/Next, Live Pill */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/nodes"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#e2e8f0] bg-white px-3.5 py-1.5 text-[13px] font-semibold text-[#334155] hover:bg-slate-50"
            >
              <ArrowLeft size={14} />
              <span>Back to Nodes</span>
            </Link>
            <nav
              aria-label="Breadcrumb"
              className="text-[13px] font-medium text-[#64748b]"
            >
              <Link href="/nodes" className="hover:text-[#0f172a]">
                Nodes
              </Link>
              <span className="mx-1.5 text-[#cbd5e1]">/</span>
              <span className="font-semibold text-[#0f172a]">
                {displayName}, {displayLocation}
              </span>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-full border border-[#e2e8f0] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#475569]">
              <span className="relative flex h-2 w-2 items-center justify-center">
                {!isOffline && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#22c55e] opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    isOffline ? "bg-[#94a3b8]" : "bg-[#22c55e]"
                  }`}
                />
              </span>
              <span>
                {isOffline
                  ? "Sensor offline"
                  : `Live, updated ${secondsAgo ?? 0}s ago`}
              </span>
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                style={{
                  backgroundColor: statusTheme.bg,
                  color: statusTheme.text,
                }}
              >
                {displayStatus}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Link
                href={`/nodes/${prevNodeId}`}
                className="inline-flex items-center gap-1 rounded-full border border-[#e2e8f0] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#334155] hover:bg-slate-50"
              >
                <ChevronLeft size={14} />
                <span>Node {prevNodeId}</span>
              </Link>
              <Link
                href={`/nodes/${nextNodeId}`}
                className="inline-flex items-center gap-1 rounded-full border border-[#e2e8f0] bg-white px-3 py-1.5 text-[12px] font-semibold text-[#334155] hover:bg-slate-50"
              >
                <span>Node {nextNodeId}</span>
                <ChevronRight size={14} />
              </Link>
            </div>
          </div>
        </div>

        {(detailError || detailData?.stale) && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#fde047] bg-[#fefce8] px-4 py-3 text-[13px] font-medium text-[#854d0e]">
            <AlertTriangle size={16} className="shrink-0 text-[#ca8a04]" />
            <span>
              {detailError
                ? "Unable to reach live sensor endpoint; displaying last known data."
                : "This sensor has not reported a new reading in the last 5 minutes; displaying last good data."}
            </span>
          </div>
        )}

        {/* 2. Hero Row */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <NodePhoto
              photo={displayPhoto}
              photoAvailable={node?.photoAvailable}
              name={displayName}
              location={displayLocation}
              status={displayStatus}
              className="rounded-3xl"
            />
          </div>

          <div className="card flex flex-col justify-between p-6 lg:col-span-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#eff6ff] px-2.5 py-0.5 text-[11px] font-bold text-[#2563eb]">
                  ID #{nodeId}
                </span>
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#64748b]">
                  <MapPin size={13} className="text-[#2563eb]" />
                  3D: [{(node?.position3D ?? [0, 0, 0]).join(", ")}] · Map:{" "}
                  {node?.mapPosition.x ?? 50}%,{" "}
                  {node?.mapPosition.y ?? 50}%
                </span>
              </div>

              <h1 className="mt-2.5 text-[32px] font-bold leading-tight tracking-[-0.8px] text-[#0f172a]">
                {displayName} · {displayLocation}
              </h1>
              <p className="mt-2 text-[14px] leading-6 text-[#64748b]">
                {displayDesc}
              </p>
            </div>

            <div
              className="mt-5 rounded-2xl border p-4"
              style={{
                backgroundColor: statusTheme.bg,
                borderColor: statusTheme.border,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
                    Current AQI
                  </div>
                  <div className="mt-1 flex items-baseline gap-2.5">
                    <span className="text-[44px] font-bold leading-none tracking-[-1.2px] text-[#0f172a]">
                      <CountNumber value={node?.aqi} />
                    </span>
                    <span
                      className="rounded-full bg-white/90 px-3 py-1 text-[12px] font-bold"
                      style={{ color: statusTheme.text }}
                    >
                      {displayStatus}
                    </span>
                  </div>
                </div>
                <div className="text-right text-[11px] font-medium text-[#475569]">
                  <div>Last updated</div>
                  <div className="font-bold text-[#0f172a]">
                    {node?.updatedAt ? formatDateTime(node.updatedAt) : "—"}
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-[13px] font-medium text-[#334155]">
                {statusTheme.message}
              </p>
            </div>
          </div>
        </section>

        {/* 3. KPI Row of 6 Cards */}
        <section
          className="kpi-grid grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
          aria-label="Node sensor metrics"
        >
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div key={kpi.label} className="kpi-card card flex items-center px-4">
                <div
                  className="mr-3 flex h-14 w-14 shrink-0 items-center justify-center rounded-[12px]"
                  style={{ backgroundColor: kpi.tint }}
                >
                  <Icon size={24} style={{ color: kpi.iconColor }} />
                </div>
                <div className="min-w-0">
                  <div className="text-[12px] font-medium text-[#64748b]">
                    {kpi.label}
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-1">
                    <span className="text-[24px] font-bold leading-none tracking-[-0.5px] text-[#0f172a]">
                      <CountNumber value={kpi.value} />
                    </span>
                    {kpi.unit && (
                      <span className="text-[11px] text-[#94a3b8]">
                        {kpi.unit}
                      </span>
                    )}
                  </div>
                  <div className="mt-1">
                    <TrendDeltaBadge delta={kpi.delta} />
                  </div>
                </div>
              </div>
            );
          })}
        </section>

        {/* 4. Charts */}
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity size={16} className="text-[#64748b]" />
                <h2 className="text-[15px] font-bold text-[#0f172a]">
                  {activeMetricOpt.label} History
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex gap-1 rounded-full bg-[#f1f5f9] p-0.5">
                  {([6, 12, 24] as RangeHours[]).map((hrs) => (
                    <button
                      key={hrs}
                      type="button"
                      onClick={() => setRangeHours(hrs)}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        rangeHours === hrs
                          ? "bg-white text-[#0f172a] shadow-sm"
                          : "text-[#64748b]"
                      }`}
                    >
                      {hrs}h
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1">
                  {METRIC_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setMetric(opt.key)}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        metric === opt.key
                          ? "bg-[#2563eb] text-white"
                          : "bg-[#f1f5f9] text-[#64748b] hover:bg-slate-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 h-[260px]">
              <ChartContainer>
                <AreaChart
                  data={rangedHistory}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="detailChartFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chartColor} stopOpacity=".25" />
                      <stop offset="100%" stopColor={chartColor} stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#edf1f6" vertical={false} />
                  <XAxis
                    dataKey="createdAt"
                    minTickGap={42}
                    tickFormatter={formatAxisTime}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={metric === "aqi" ? [0, 150] : ["auto", "auto"]}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    labelFormatter={(label) => formatDateTime(String(label))}
                    contentStyle={{
                      border: "1px solid #e8ecf2",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey={metric}
                    stroke={chartColor}
                    strokeWidth={2}
                    fill="url(#detailChartFill)"
                    isAnimationActive={false}
                    connectNulls
                  />
                </AreaChart>
              </ChartContainer>
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-bold text-[#0f172a]">
                Node AQI vs Campus Average (24h)
              </h2>
              <span className="text-[12px] font-semibold text-[#64748b]">
                Campus Avg: {detailData?.campusAvgAqi ?? "—"}
              </span>
            </div>

            <div className="mt-4 h-[260px]">
              <ChartContainer>
                <LineChart
                  data={rangedHistory}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid stroke="#edf1f6" vertical={false} />
                  <XAxis
                    dataKey="createdAt"
                    minTickGap={42}
                    tickFormatter={formatAxisTime}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 150]}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    labelFormatter={(label) => formatDateTime(String(label))}
                    contentStyle={{
                      border: "1px solid #e8ecf2",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Line
                    type="monotone"
                    dataKey="aqi"
                    name={displayName}
                    stroke="#2563eb"
                    strokeWidth={2.2}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="campusAvgAqi"
                    name="Campus Avg"
                    stroke="#94a3b8"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ChartContainer>
            </div>
          </div>
        </section>

        {/* 5. Stats Cards + Time in Status Bar */}
        <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            { label: "24h Min AQI", value: formatNum(stats?.min.aqi) },
            { label: "24h Max AQI", value: formatNum(stats?.max.aqi) },
            { label: "24h Average AQI", value: formatNum(stats?.avg.aqi) },
            {
              label: "Peak Time",
              value: stats?.peak.createdAt
                ? `${formatAxisTime(stats.peak.createdAt)} (${stats.peak.aqi})`
                : "—",
            },
          ].map((s) => (
            <div key={s.label} className="card px-4 py-3.5">
              <div className="text-[11px] font-medium text-[#64748b]">
                {s.label}
              </div>
              <div className="mt-1 text-[20px] font-bold text-[#0f172a]">
                {s.value}
              </div>
            </div>
          ))}

          <div className="card col-span-2 px-4 py-3.5 md:col-span-1">
            <div className="text-[11px] font-medium text-[#64748b]">
              24h Status Breakdown
            </div>
            <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                style={{
                  width: `${(statusHours.good / hoursSum) * 100}%`,
                  backgroundColor: "#22c55e",
                }}
                title={`Good: ${statusHours.good}h`}
              />
              <div
                style={{
                  width: `${(statusHours.moderate / hoursSum) * 100}%`,
                  backgroundColor: "#facc15",
                }}
                title={`Moderate: ${statusHours.moderate}h`}
              />
              <div
                style={{
                  width: `${(statusHours.poor / hoursSum) * 100}%`,
                  backgroundColor: "#ef4444",
                }}
                title={`Poor: ${statusHours.poor}h`}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] font-semibold text-[#64748b]">
              <span>Good {statusHours.good}h</span>
              <span>Mod {statusHours.moderate}h</span>
              <span>Poor {statusHours.poor}h</span>
            </div>
          </div>
        </section>

        {/* 6. Paginated History Table + Download CSV */}
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8ecf2] px-5 py-4">
            <div>
              <h2 className="text-[15px] font-bold text-[#0f172a]">
                Recent Readings
              </h2>
              <p className="text-[12px] text-[#64748b]">
                {reversedHistory.length} readings in the last 24 hours
              </p>
            </div>
            <button
              type="button"
              onClick={downloadCsv}
              disabled={fullHistory.length === 0}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2563eb] px-4 py-2 text-[12px] font-semibold text-white shadow-sm hover:bg-[#1d4ed8] disabled:opacity-50"
            >
              <Download size={14} />
              <span>Download CSV</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e8ecf2] text-[12px] font-semibold text-[#64748b]">
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">AQI</th>
                  <th className="px-4 py-3">PM2.5</th>
                  <th className="px-4 py-3">PM10</th>
                  <th className="px-4 py-3">Temp</th>
                  <th className="px-4 py-3">Humidity</th>
                  <th className="px-4 py-3">CO₂</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {pagedHistory.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-6 text-center text-sm text-[#64748b]"
                    >
                      No readings available in the last 24 hours.
                    </td>
                  </tr>
                ) : (
                  pagedHistory.map((pt) => {
                    const badge = STATUS_BADGES[pt.status];
                    return (
                      <tr
                        key={pt.createdAt}
                        className="border-b border-[#f1f4f8] last:border-b-0"
                      >
                        <td className="px-4 py-3 font-medium text-[#0f172a]">
                          {formatDateTime(pt.createdAt)}
                        </td>
                        <td className="px-4 py-3 font-bold text-[#0f172a]">
                          {pt.aqi}
                        </td>
                        <td className="px-4 py-3 text-[#334155]">
                          {pt.pm25 !== null ? `${pt.pm25} µg/m³` : "—"}
                        </td>
                        <td className="px-4 py-3 text-[#334155]">
                          {pt.pm10 !== null ? `${pt.pm10} µg/m³` : "—"}
                        </td>
                        <td className="px-4 py-3 text-[#334155]">
                          {pt.temperature !== null
                            ? `${pt.temperature} °C`
                            : "—"}
                        </td>
                        <td className="px-4 py-3 text-[#334155]">
                          {pt.humidity !== null ? `${pt.humidity} %` : "—"}
                        </td>
                        <td className="px-4 py-3 text-[#334155]">
                          {pt.co2 !== null ? `${pt.co2} ppm` : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                            style={{
                              backgroundColor: badge.bg,
                              color: badge.text,
                            }}
                          >
                            {pt.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[#e8ecf2] px-5 py-3 text-[12px] text-[#64748b]">
              <span>
                Page {safePage} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="rounded-full border border-[#e2e8f0] bg-white px-3 py-1 font-semibold text-[#334155] disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="rounded-full border border-[#e2e8f0] bg-white px-3 py-1 font-semibold text-[#334155] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>

        {/* 7. Alerts & 8. Mini Map */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="card overflow-hidden lg:col-span-6">
            <div className="flex items-center justify-between border-b border-[#e8ecf2] px-5 py-4">
              <div className="flex items-center gap-2">
                <Bell size={15} className="text-[#64748b]" />
                <h2 className="text-[15px] font-bold text-[#0f172a]">
                  {displayName} Alerts
                </h2>
              </div>
              <Link
                href="/alerts"
                className="text-[12px] font-semibold text-[#2563eb] hover:underline"
              >
                All campus alerts →
              </Link>
            </div>
            <div className="divide-y divide-[#eef1f5]">
              {nodeAlerts.length === 0 ? (
                <div className="px-5 py-6 text-sm text-[#64748b]">
                  No Moderate or Poor alerts recorded for {displayName} in the
                  last 24 hours.
                </div>
              ) : (
                nodeAlerts.map((alert) => {
                  const badge = STATUS_BADGES[alert.level];
                  return (
                    <div
                      key={alert.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#0f172a]">
                          {alert.message}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#94a3b8]">
                          {alert.time}
                        </div>
                      </div>
                      <span
                        className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold"
                        style={{
                          backgroundColor: badge.bg,
                          color: badge.text,
                        }}
                      >
                        {alert.level}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="card p-4 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-[#0f172a]">
                Campus Location
              </h2>
              <Link
                href={`/nodes?node=${nodeId}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#2563eb] px-3.5 py-1.5 text-[12px] font-semibold text-white shadow-sm hover:bg-[#1d4ed8]"
              >
                <Box size={13} />
                <span>Open in 3D map</span>
              </Link>
            </div>
            <div className="h-[260px]">
              <CampusMapSvg
                selectedNodeId={nodeId}
                dimmedExceptNodeId={nodeId}
              />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
