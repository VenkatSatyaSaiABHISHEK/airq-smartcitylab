"use client";

import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  Clock,
  Download,
  Droplets,
  Flame,
  Gauge,
  Leaf,
  Thermometer,
  Wind,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactElement } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { statusColor, type AqiStatus } from "@/lib/aqi";
import type { NodeHistoryPoint } from "@/lib/nodes";
import { useLiveData, useNodes, useSecondsAgo } from "@/lib/useLiveData";
import { ChartContainer } from "@/components/ui/ChartContainer";
import { CountNumber } from "@/components/ui/CountNumber";

type RangeHours = 6 | 12 | 24;
type TrendMetric = "aqi" | "pm25" | "pm10" | "temperature" | "humidity";

const METRIC_TABS: Array<{
  key: TrendMetric;
  label: string;
  unit: string;
  color: string;
}> = [
  { key: "aqi", label: "AQI", unit: "", color: "#22c55e" },
  { key: "pm25", label: "PM2.5", unit: "µg/m³", color: "#3b82f6" },
  { key: "pm10", label: "PM10", unit: "µg/m³", color: "#8b5cf6" },
  { key: "temperature", label: "Temp", unit: "°C", color: "#f97316" },
  { key: "humidity", label: "Humidity", unit: "%", color: "#0ea5e9" },
];

const STATUS_PILL_STYLES: Record<AqiStatus, { bg: string; text: string }> = {
  Good: { bg: "#dcfce7", text: "#16a34a" },
  Satisfactory: { bg: "#ecfccb", text: "#4d7c0f" },
  Moderate: { bg: "#fef9c3", text: "#a16207" },
  Poor: { bg: "#ffedd5", text: "#c2410c" },
  "Very Poor": { bg: "#fee2e2", text: "#dc2626" },
  Severe: { bg: "#fecdd3", text: "#991b1b" },
  Offline: { bg: "#f1f5f9", text: "#64748b" },
};

function formatAxisTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const h = String(date.getHours()).padStart(2, "0");
  const m = String(date.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

function ChartBody({
  isLoading,
  isEmpty,
  children,
}: {
  isLoading: boolean;
  isEmpty: boolean;
  children: ReactElement;
}) {
  if (isLoading && isEmpty) {
    return (
      <div className="h-full w-full animate-pulse rounded-xl bg-slate-100" />
    );
  }
  if (isEmpty) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-xl border border-dashed border-[#e2e8f0] bg-[#f8fafc] px-4 text-center text-[13px] font-medium text-[#64748b]">
        No data yet, waiting for sensor
      </div>
    );
  }
  return <ChartContainer>{children}</ChartContainer>;
}

function formatTooltipTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function roundNum(val: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

export default function AnalyticsPage() {
  const { data: liveData, isLoading: liveLoading } = useLiveData();
  const { data: nodesData, isLoading: nodesLoading } = useNodes();

  const [rangeHours, setRangeHours] = useState<RangeHours>(24);
  const [selectedMetric, setSelectedMetric] = useState<TrendMetric>("aqi");

  const fullHistory = useMemo(() => liveData?.history ?? [], [liveData]);
  const nodes = useMemo(() => nodesData?.nodes ?? [], [nodesData]);
  const counts = nodesData?.counts ?? {
    total: nodes.length,
    good: 0,
    moderate: 0,
    poor: 0,
    offline: 0,
  };

  const secondsAgo = useSecondsAgo(nodesData?.updatedAt ?? liveData?.updatedAt);
  const isStale = nodesData ? nodesData.stale : true;

  const filteredHistory = useMemo(() => {
    if (fullHistory.length === 0) return [];
    const lastIso = fullHistory[fullHistory.length - 1]?.createdAt;
    const lastTs = lastIso ? Date.parse(lastIso) : NaN;
    if (Number.isNaN(lastTs)) return fullHistory;
    const cutoff = lastTs - rangeHours * 60 * 60 * 1000;
    const subset = fullHistory.filter((pt) => {
      const ts = Date.parse(pt.createdAt);
      return !Number.isNaN(ts) && ts >= cutoff;
    });
    return subset.length > 0 ? subset : fullHistory;
  }, [fullHistory, rangeHours]);

  // Derived history statistics
  const historyStats = useMemo(() => {
    if (filteredHistory.length === 0) {
      return {
        avgAqi: null as number | null,
        minAqi: null as number | null,
        maxAqi: null as number | null,
        peakTime: null as string | null,
        avgPm25: null as number | null,
        avgPm10: null as number | null,
        pmRatio: null as number | null,
        avgTemp: null as number | null,
        avgHumidity: null as number | null,
        goodPct: 0,
        moderatePct: 0,
        poorPct: 0,
      };
    }

    let aqiSum = 0;
    let minAqi = Infinity;
    let maxAqi = -Infinity;
    let peakTime: string | null = null;
    let pm25Sum = 0;
    let pm25Count = 0;
    let pm10Sum = 0;
    let pm10Count = 0;
    let tempSum = 0;
    let tempCount = 0;
    let humSum = 0;
    let humCount = 0;
    let good = 0;
    let moderate = 0;
    let poor = 0;

    for (const pt of filteredHistory) {
      aqiSum += pt.aqi;
      if (pt.aqi < minAqi) minAqi = pt.aqi;
      if (pt.aqi > maxAqi) {
        maxAqi = pt.aqi;
        peakTime = pt.createdAt;
      }
      if (pt.pm25 !== null) {
        pm25Sum += pt.pm25;
        pm25Count += 1;
      }
      if (pt.pm10 !== null) {
        pm10Sum += pt.pm10;
        pm10Count += 1;
      }
      if (pt.temperature !== null) {
        tempSum += pt.temperature;
        tempCount += 1;
      }
      if (pt.humidity !== null) {
        humSum += pt.humidity;
        humCount += 1;
      }
      if (pt.status === "Good") good += 1;
      else if (pt.status === "Moderate") moderate += 1;
      else if (pt.status === "Poor") poor += 1;
    }

    const totalStatus = Math.max(1, good + moderate + poor);
    const avgPm25 = pm25Count > 0 ? roundNum(pm25Sum / pm25Count, 1) : null;
    const avgPm10 = pm10Count > 0 ? roundNum(pm10Sum / pm10Count, 1) : null;
    const pmRatio =
      avgPm25 !== null && avgPm10 !== null && avgPm10 > 0
        ? roundNum(avgPm25 / avgPm10, 2)
        : null;

    return {
      avgAqi: Math.round(aqiSum / filteredHistory.length),
      minAqi: Number.isFinite(minAqi) ? minAqi : null,
      maxAqi: Number.isFinite(maxAqi) ? maxAqi : null,
      peakTime,
      avgPm25,
      avgPm10,
      pmRatio,
      avgTemp: tempCount > 0 ? roundNum(tempSum / tempCount, 1) : null,
      avgHumidity: humCount > 0 ? Math.round(humSum / humCount) : null,
      goodPct: Math.round((good / totalStatus) * 100),
      moderatePct: Math.round((moderate / totalStatus) * 100),
      poorPct: Math.round((poor / totalStatus) * 100),
    };
  }, [filteredHistory]);

  // Derived campus node insights
  const nodeInsights = useMemo(() => {
    const validNodes = nodes.filter((n) => n.aqi !== null);
    if (validNodes.length === 0) {
      return {
        campusAvgAqi: null as number | null,
        cleanest: null as (typeof nodes)[number] | null,
        mostPolluted: null as (typeof nodes)[number] | null,
        sortedDesc: [] as typeof nodes,
      };
    }
    const sortedAsc = [...validNodes].sort(
      (a, b) => (a.aqi ?? 0) - (b.aqi ?? 0)
    );
    const sortedDesc = [...nodes].sort((a, b) => (b.aqi ?? 0) - (a.aqi ?? 0));
    const campusAvgAqi = Math.round(
      validNodes.reduce((sum, n) => sum + (n.aqi ?? 0), 0) / validNodes.length
    );

    return {
      campusAvgAqi,
      cleanest: sortedAsc[0],
      mostPolluted: sortedAsc[sortedAsc.length - 1],
      sortedDesc,
    };
  }, [nodes]);

  // Hourly profile grouped from filteredHistory
  const hourlyProfile = useMemo(() => {
    const buckets = new Map<number, { sum: number; count: number }>();
    for (const pt of filteredHistory) {
      const date = new Date(pt.createdAt);
      if (Number.isNaN(date.getTime())) continue;
      const hr = date.getHours();
      const curr = buckets.get(hr) ?? { sum: 0, count: 0 };
      curr.sum += pt.aqi;
      curr.count += 1;
      buckets.set(hr, curr);
    }

    return Array.from(buckets.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([hr, val]) => {
        const avg = Math.round(val.sum / val.count);
        return {
          hour: `${String(hr).padStart(2, "0")}:00`,
          aqi: avg,
          color:
            avg <= 50 ? "#22c55e" : avg <= 100 ? "#facc15" : "#ef4444",
        };
      });
  }, [filteredHistory]);

  const nodeChartData = useMemo(
    () =>
      nodes.map((node) => ({
        name: `N${node.id}`,
        fullName: `${node.name} · ${node.location}`,
        aqi: node.aqi ?? 0,
        pm25: node.pm25 ?? 0,
        pm10: node.pm10 ?? 0,
        color: statusColor(node.status),
      })),
    [nodes]
  );

  const statusDonutData = [
    { name: "Good", value: counts.good, fill: "#22c55e" },
    { name: "Moderate", value: counts.moderate, fill: "#facc15" },
    { name: "Poor", value: counts.poor, fill: "#ef4444" },
    { name: "Offline", value: counts.offline, fill: "#94a3b8" },
  ].filter((d) => d.value > 0);

  const activeMetricTab =
    METRIC_TABS.find((m) => m.key === selectedMetric) ?? METRIC_TABS[0];

  function exportAnalyticsCsv() {
    if (filteredHistory.length === 0) return;
    const header =
      "Timestamp,AQI,PM2.5,PM10,Temperature,Humidity,CO2,Status";
    const rows = filteredHistory.map(
      (pt: NodeHistoryPoint) =>
        `"${pt.createdAt}",${pt.aqi},${pt.pm25 ?? ""},${pt.pm10 ?? ""},${pt.temperature ?? ""},${pt.humidity ?? ""},${pt.co2 ?? ""},${pt.status}`
    );
    const blob = new Blob([[header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `campus-analytics-${rangeHours}h.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-[calc(100vh-68px)] bg-[#f7f9fc] px-5 py-6 sm:px-7">
      <div className="dashboard-shell mx-auto space-y-5">
        {/* Header + Controls */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-end justify-between gap-4"
        >
          <div>
            <h1 className="text-[36px] font-bold tracking-[-1px] text-[#0f172a]">
              Analytics
            </h1>
            <p className="mt-1 text-sm text-[#64748b]">
              Live campus air quality trends, pollutant correlations, and node comparison
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Live Indicator */}
            <div className="flex items-center gap-2 rounded-full border border-[#e2e8f0] bg-white px-3.5 py-2 text-[12px] font-semibold text-[#475569]">
              <span className="relative flex h-2 w-2 items-center justify-center">
                {!isStale && (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#22c55e] opacity-75" />
                )}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    isStale ? "bg-[#94a3b8]" : "bg-[#22c55e]"
                  }`}
                />
              </span>
              <span>
                {!nodesData
                  ? "Connecting..."
                  : isStale
                    ? "Sensor offline"
                    : `Live · ${secondsAgo ?? 0}s ago`}
              </span>
            </div>

            {/* Range Toggle */}
            <div className="flex items-center gap-1 rounded-full border border-[#e2e8f0] bg-white p-1">
              {([6, 12, 24] as RangeHours[]).map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() => setRangeHours(hrs)}
                  className={`rounded-full px-3 py-1 text-[12px] font-semibold transition-colors ${
                    rangeHours === hrs
                      ? "bg-[#2563eb] text-white"
                      : "text-[#64748b] hover:text-[#0f172a]"
                  }`}
                >
                  {hrs}h
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={exportAnalyticsCsv}
              disabled={filteredHistory.length === 0}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#2563eb] px-4 py-2 text-[12px] font-semibold text-white shadow-sm hover:bg-[#1d4ed8] disabled:opacity-50"
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>
          </div>
        </motion.section>

        {/* Top 6 Analytics Insight Cards */}
        <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <div className="card flex items-center gap-3 px-4 py-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#eaf1ff] text-[#2563eb]">
              <Gauge size={20} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#64748b]">
                Campus Avg AQI
              </div>
              <div className="text-[22px] font-bold leading-tight text-[#0f172a]">
                <CountNumber value={nodeInsights.campusAvgAqi} />
              </div>
              <div className="truncate text-[10px] text-[#94a3b8]">
                Across {counts.total} nodes
              </div>
            </div>
          </div>

          <div className="card flex items-center gap-3 px-4 py-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fee2e2] text-[#dc2626]">
              <Flame size={20} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#64748b]">
                {rangeHours}h Peak AQI
              </div>
              <div className="text-[22px] font-bold leading-tight text-[#0f172a]">
                <CountNumber value={historyStats.maxAqi} />
              </div>
              <div className="truncate text-[10px] text-[#94a3b8]">
                {historyStats.peakTime
                  ? `At ${formatAxisTime(historyStats.peakTime)}`
                  : "—"}
              </div>
            </div>
          </div>

          <div className="card flex items-center gap-3 px-4 py-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#eaf8ee] text-[#16a34a]">
              <Award size={20} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#64748b]">
                Cleanest Zone
              </div>
              <div className="text-[22px] font-bold leading-tight text-[#0f172a]">
                <CountNumber value={nodeInsights.cleanest?.aqi} />
              </div>
              <div className="truncate text-[10px] font-medium text-[#16a34a]">
                {nodeInsights.cleanest
                  ? `${nodeInsights.cleanest.name} · ${nodeInsights.cleanest.location}`
                  : "—"}
              </div>
            </div>
          </div>

          <div className="card flex items-center gap-3 px-4 py-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fef9c3] text-[#a16207]">
              <AlertTriangle size={20} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#64748b]">
                Highest AQI Zone
              </div>
              <div className="text-[22px] font-bold leading-tight text-[#0f172a]">
                <CountNumber value={nodeInsights.mostPolluted?.aqi} />
              </div>
              <div className="truncate text-[10px] font-medium text-[#dc2626]">
                {nodeInsights.mostPolluted
                  ? `${nodeInsights.mostPolluted.name} · ${nodeInsights.mostPolluted.location}`
                  : "—"}
              </div>
            </div>
          </div>

          <div className="card flex items-center gap-3 px-4 py-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#f1ecff] text-[#8b5cf6]">
              <Wind size={20} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#64748b]">
                {rangeHours}h Avg PM2.5 / PM10
              </div>
              <div className="text-[18px] font-bold leading-tight text-[#0f172a]">
                {historyStats.avgPm25 ?? "—"} / {historyStats.avgPm10 ?? "—"}
              </div>
              <div className="truncate text-[10px] text-[#94a3b8]">
                {historyStats.pmRatio !== null
                  ? `PM2.5/PM10 ratio: ${historyStats.pmRatio}`
                  : "µg/m³"}
              </div>
            </div>
          </div>

          <div className="card flex items-center gap-3 px-4 py-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fff1df] text-[#f97316]">
              <Thermometer size={20} />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#64748b]">
                {rangeHours}h Avg Climate
              </div>
              <div className="text-[18px] font-bold leading-tight text-[#0f172a]">
                {historyStats.avgTemp !== null ? `${historyStats.avgTemp}°C` : "—"} ·{" "}
                {historyStats.avgHumidity !== null
                  ? `${historyStats.avgHumidity}%`
                  : "—"}
              </div>
              <div className="truncate text-[10px] text-[#94a3b8]">
                {filteredHistory.length} live samples
              </div>
            </div>
          </div>
        </section>

        {/* Row 1: Multi-Metric Trend + Color-Coded AQI by Node */}
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity size={16} className="text-[#64748b]" />
                <h2 className="text-sm font-bold text-[#0f172a]">
                  {activeMetricTab.label} Trend — Last {rangeHours} Hours
                </h2>
              </div>
              <div className="flex flex-wrap gap-1">
                {METRIC_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSelectedMetric(tab.key)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      selectedMetric === tab.key
                        ? "bg-[#2563eb] text-white"
                        : "bg-[#f1f5f9] text-[#64748b] hover:bg-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 h-[300px] w-full">
              <ChartBody
                isLoading={liveLoading && !liveData}
                isEmpty={filteredHistory.length === 0}
              >
                <AreaChart
                  data={filteredHistory}
                  margin={{ top: 8, right: 12, left: -15, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="analyticsMetricFill" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor={activeMetricTab.color}
                        stopOpacity=".25"
                      />
                      <stop
                        offset="100%"
                        stopColor={activeMetricTab.color}
                        stopOpacity="0"
                      />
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
                    domain={selectedMetric === "aqi" ? [0, 150] : ["auto", "auto"]}
                    axisLine={false}
                    tickLine={false}
                  />
                  {selectedMetric === "aqi" && (
                    <ReferenceLine
                      y={100}
                      stroke="#ef4444"
                      strokeDasharray="4 4"
                      strokeOpacity={0.5}
                    />
                  )}
                  <Tooltip
                    labelFormatter={(label) => formatTooltipTime(String(label))}
                    formatter={(val) => [
                      `${val ?? "—"}${
                        activeMetricTab.unit ? ` ${activeMetricTab.unit}` : ""
                      }`,
                      activeMetricTab.label,
                    ]}
                    contentStyle={{
                      border: "1px solid #e8ecf2",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey={selectedMetric}
                    stroke={activeMetricTab.color}
                    strokeWidth={2.2}
                    fill="url(#analyticsMetricFill)"
                    isAnimationActive={false}
                    connectNulls
                  />
                </AreaChart>
              </ChartBody>
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 size={16} className="text-[#64748b]" />
                <h2 className="text-sm font-bold text-[#0f172a]">
                  Live AQI by Campus Node
                </h2>
              </div>
              <span className="text-[11px] font-medium text-[#64748b]">
                Color-coded by status
              </span>
            </div>
            <div className="mt-4 h-[300px] w-full">
              <ChartBody
                isLoading={nodesLoading && !nodesData}
                isEmpty={nodeChartData.length === 0}
              >
                <BarChart
                  data={nodeChartData}
                  margin={{ top: 8, right: 12, left: -15, bottom: 0 }}
                >
                  <CartesianGrid stroke="#edf1f6" vertical={false} />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                  />
                  <YAxis
                    domain={[0, 150]}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ReferenceLine
                    y={50}
                    stroke="#22c55e"
                    strokeDasharray="3 3"
                    strokeOpacity={0.5}
                  />
                  <ReferenceLine
                    y={100}
                    stroke="#ef4444"
                    strokeDasharray="3 3"
                    strokeOpacity={0.5}
                  />
                  <Tooltip
                    cursor={{ fill: "#f8fafc" }}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullName ?? ""
                    }
                    contentStyle={{
                      border: "1px solid #e8ecf2",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="aqi" name="AQI" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {nodeChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ChartBody>
            </div>
          </div>
        </section>

        {/* Row 2: PM2.5 vs PM10 + Temperature vs Humidity */}
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <div className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Leaf size={16} className="text-[#3b82f6]" />
                <h2 className="text-sm font-bold text-[#0f172a]">
                  Particulate Matter: PM2.5 vs PM10 (µg/m³)
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-[#64748b]">
                {rangeHours}h readings
              </span>
            </div>
            <div className="mt-4 h-[280px] w-full">
              <ChartBody
                isLoading={liveLoading && !liveData}
                isEmpty={filteredHistory.length === 0}
              >
                <LineChart
                  data={filteredHistory}
                  margin={{ top: 8, right: 12, left: -15, bottom: 0 }}
                >
                  <CartesianGrid stroke="#edf1f6" vertical={false} />
                  <XAxis
                    dataKey="createdAt"
                    minTickGap={42}
                    tickFormatter={formatAxisTime}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis axisLine={false} tickLine={false} />
                  <Tooltip
                    labelFormatter={(label) => formatTooltipTime(String(label))}
                    contentStyle={{
                      border: "1px solid #e8ecf2",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Line
                    type="monotone"
                    dataKey="pm25"
                    name="PM2.5 (µg/m³)"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="pm10"
                    name="PM10 (µg/m³)"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls
                  />
                </LineChart>
              </ChartBody>
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Droplets size={16} className="text-[#0ea5e9]" />
                <h2 className="text-sm font-bold text-[#0f172a]">
                  Microclimate: Temperature (°C) &amp; Humidity (%)
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-[#64748b]">
                Dual-axis trend
              </span>
            </div>
            <div className="mt-4 h-[280px] w-full">
              <ChartBody
                isLoading={liveLoading && !liveData}
                isEmpty={filteredHistory.length === 0}
              >
                <LineChart
                  data={filteredHistory}
                  margin={{ top: 8, right: 0, left: -15, bottom: 0 }}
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
                    yAxisId="temp"
                    domain={["auto", "auto"]}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="hum"
                    orientation="right"
                    domain={[0, 100]}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    labelFormatter={(label) => formatTooltipTime(String(label))}
                    contentStyle={{
                      border: "1px solid #e8ecf2",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Line
                    yAxisId="temp"
                    type="monotone"
                    dataKey="temperature"
                    name="Temp (°C)"
                    stroke="#f97316"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls
                  />
                  <Line
                    yAxisId="hum"
                    type="monotone"
                    dataKey="humidity"
                    name="Humidity (%)"
                    stroke="#0ea5e9"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls
                  />
                </LineChart>
              </ChartBody>
            </div>
          </div>
        </section>

        {/* Row 3: Status Distribution + Hourly Profile + PM2.5/PM10 by Node */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="card p-5 lg:col-span-4">
            <h2 className="text-sm font-bold text-[#0f172a]">
              Node Status &amp; {rangeHours}h Air Quality Mix
            </h2>
            <div className="mt-3 flex items-center gap-4">
              <div className="relative h-[140px] w-[140px] shrink-0">
                <ChartContainer>
                  <PieChart>
                    <Pie
                      data={
                        statusDonutData.length > 0
                          ? statusDonutData
                          : [{ name: "Loading", value: 1, fill: "#e2e8f0" }]
                      }
                      dataKey="value"
                      innerRadius={48}
                      outerRadius={64}
                      paddingAngle={statusDonutData.length > 1 ? 3 : 0}
                      cornerRadius={5}
                      startAngle={90}
                      endAngle={-270}
                      stroke="#fff"
                      strokeWidth={3}
                      isAnimationActive={false}
                    />
                  </PieChart>
                </ChartContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[22px] font-bold leading-none text-[#0f172a]">
                    {counts.total}
                  </span>
                  <span className="mt-0.5 text-[11px] font-medium text-[#64748b]">
                    Nodes
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-2 text-[12px] text-[#64748b]">
                {[
                  { label: "Good", count: counts.good, color: "#22c55e" },
                  { label: "Moderate", count: counts.moderate, color: "#facc15" },
                  { label: "Poor", count: counts.poor, color: "#ef4444" },
                  { label: "Offline", count: counts.offline, color: "#94a3b8" },
                ].map((row) => (
                  <div key={row.label} className="flex items-center">
                    <span
                      className="mr-2 h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: row.color }}
                    />
                    <span>{row.label}</span>
                    <span className="ml-auto font-bold text-[#0f172a]">
                      {row.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 border-t border-[#f1f4f8] pt-3">
              <div className="text-[11px] font-semibold text-[#64748b]">
                {rangeHours}h Time-in-Grade Breakdown
              </div>
              <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  style={{ width: `${historyStats.goodPct}%`, backgroundColor: "#22c55e" }}
                  title={`Good: ${historyStats.goodPct}%`}
                />
                <div
                  style={{
                    width: `${historyStats.moderatePct}%`,
                    backgroundColor: "#facc15",
                  }}
                  title={`Moderate: ${historyStats.moderatePct}%`}
                />
                <div
                  style={{ width: `${historyStats.poorPct}%`, backgroundColor: "#ef4444" }}
                  title={`Poor: ${historyStats.poorPct}%`}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-[10px] font-semibold text-[#64748b]">
                <span>Good {historyStats.goodPct}%</span>
                <span>Moderate {historyStats.moderatePct}%</span>
                <span>Poor {historyStats.poorPct}%</span>
              </div>
            </div>
          </div>

          <div className="card p-5 lg:col-span-4">
            <div className="flex items-center gap-2">
              <Clock size={15} className="text-[#64748b]" />
              <h2 className="text-sm font-bold text-[#0f172a]">
                Hourly Average AQI Profile
              </h2>
            </div>
            <div className="mt-3 h-[230px] w-full">
              <ChartBody
                isLoading={liveLoading && !liveData}
                isEmpty={hourlyProfile.length === 0}
              >
                <BarChart
                  data={hourlyProfile}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid stroke="#edf1f6" vertical={false} />
                  <XAxis
                    dataKey="hour"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 10, fill: "#64748b" }}
                  />
                  <YAxis domain={[0, 150]} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "#f8fafc" }}
                    contentStyle={{
                      border: "1px solid #e8ecf2",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="aqi" name="Avg AQI" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                    {hourlyProfile.map((entry) => (
                      <Cell key={entry.hour} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ChartBody>
            </div>
          </div>

          <div className="card p-5 lg:col-span-4">
            <h2 className="text-sm font-bold text-[#0f172a]">
              PM2.5 vs PM10 by Node
            </h2>
            <div className="mt-3 h-[230px] w-full">
              <ChartBody
                isLoading={nodesLoading && !nodesData}
                isEmpty={nodeChartData.length === 0}
              >
                <BarChart
                  data={nodeChartData}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid stroke="#edf1f6" vertical={false} />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 10, fill: "#64748b" }}
                  />
                  <YAxis axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "#f8fafc" }}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullName ?? ""
                    }
                    contentStyle={{
                      border: "1px solid #e8ecf2",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar
                    dataKey="pm25"
                    name="PM2.5"
                    fill="#3b82f6"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="pm10"
                    name="PM10"
                    fill="#8b5cf6"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ChartBody>
            </div>
          </div>
        </section>

        {/* Row 4: Full Node Comparison Matrix */}
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e8ecf2] px-5 py-4">
            <div>
              <h2 className="text-[15px] font-bold text-[#0f172a]">
                Campus Node Ranking &amp; Live Metrics
              </h2>
              <p className="text-[12px] text-[#64748b]">
                Sorted from highest to lowest AQI across all {nodes.length} nodes
              </p>
            </div>
            <Link
              href="/nodes"
              className="rounded-full border border-[#e2e8f0] bg-white px-3.5 py-1.5 text-[12px] font-semibold text-[#334155] hover:bg-slate-50"
            >
              Open 3D Map →
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#e8ecf2] text-[12px] font-semibold text-[#64748b]">
                  <th className="px-4 py-3">Node</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">AQI</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">PM2.5</th>
                  <th className="px-4 py-3">PM10</th>
                  <th className="px-4 py-3">Temp</th>
                  <th className="px-4 py-3">Humidity</th>
                  <th className="px-4 py-3">CO₂</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {nodeInsights.sortedDesc.map((node) => {
                  const pill = STATUS_PILL_STYLES[node.status];
                  const barPct = Math.min(
                    100,
                    Math.max(4, Math.round(((node.aqi ?? 0) / 200) * 100))
                  );
                  return (
                    <tr
                      key={node.id}
                      className="border-b border-[#f1f4f8] last:border-b-0 hover:bg-[#f8fafc]"
                    >
                      <td className="px-4 py-3.5 font-semibold text-[#0f172a]">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: statusColor(node.status) }}
                          />
                          <span>{node.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-[#475569]">
                        {node.location}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="w-8 font-bold text-[#0f172a]">
                            {node.aqi ?? "—"}
                          </span>
                          <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 sm:block">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${barPct}%`,
                                backgroundColor: statusColor(node.status),
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: pill.bg,
                            color: pill.text,
                          }}
                        >
                          {node.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-[#334155]">
                        {node.pm25 !== null ? `${node.pm25} µg/m³` : "—"}
                      </td>
                      <td className="px-4 py-3.5 text-[#334155]">
                        {node.pm10 !== null ? `${node.pm10} µg/m³` : "—"}
                      </td>
                      <td className="px-4 py-3.5 text-[#334155]">
                        {node.temperature !== null
                          ? `${node.temperature} °C`
                          : "—"}
                      </td>
                      <td className="px-4 py-3.5 text-[#334155]">
                        {node.humidity !== null ? `${node.humidity} %` : "—"}
                      </td>
                      <td className="px-4 py-3.5 text-[#334155]">
                        {node.co2 !== null ? `${node.co2} ppm` : "—"}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            node.isLive
                              ? "bg-[#eff6ff] text-[#2563eb]"
                              : "bg-[#f1f5f9] text-[#64748b]"
                          }`}
                        >
                          {node.isLive ? "KTOP Live" : "Offline"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <Link
                          href={`/nodes/${node.id}`}
                          className="text-[12px] font-semibold text-[#2563eb] hover:underline"
                        >
                          Details →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
