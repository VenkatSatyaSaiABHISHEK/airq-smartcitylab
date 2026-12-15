"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowUpRight,
  Cloud,
  Download,
  Droplets,
  Flame,
  Thermometer,
  Wind,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartContainer } from "@/components/ui/ChartContainer";
import { statusColor, type AqiStatus } from "@/lib/aqi";
import type {
  LiveNodeReading,
  NodeDetailApiResponse,
  NodeHistoryPoint,
} from "@/lib/nodes";
import { useSecondsAgo } from "@/lib/useLiveData";
import { CountNumber } from "@/components/ui/CountNumber";
import { NodePhoto } from "./NodePhoto";

type ChartMetric = "aqi" | "pm25" | "pm10" | "temperature" | "humidity" | "co2";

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
    message: "Minimal impact — conditions are within safe limits.",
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
    message: "No live reading in the last 5 minutes.",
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

function formatTooltipTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatMetricBadge(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return Number.isInteger(val) ? String(val) : String(Math.round(val * 10) / 10);
}

function LastMetricDot({
  cx,
  cy,
  index,
  payload,
  totalLength,
  metricKey,
  badgeColor,
}: {
  cx?: number;
  cy?: number;
  index?: number;
  payload?: NodeHistoryPoint;
  totalLength: number;
  metricKey: ChartMetric;
  badgeColor: string;
}) {
  if (
    cx === undefined ||
    cy === undefined ||
    totalLength === 0 ||
    index !== totalLength - 1
  ) {
    return null;
  }

  const raw = payload ? payload[metricKey] : null;
  if (raw === null || raw === undefined) return null;
  const label = formatMetricBadge(raw);
  const width = Math.max(30, label.length * 7.5 + 14);

  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r="5"
        fill={badgeColor}
        stroke="#ffffff"
        strokeWidth="2.5"
      />
      <rect
        x={cx - width / 2}
        y={cy - 32}
        width={width}
        height="21"
        rx="7"
        fill={badgeColor}
      />
      <text
        x={cx}
        y={cy - 18}
        textAnchor="middle"
        fill="#ffffff"
        fontSize="11"
        fontWeight="700"
      >
        {label}
      </text>
    </g>
  );
}

type NodeSlideOverPanelProps = {
  node: LiveNodeReading | undefined;
  detail: NodeDetailApiResponse | undefined;
  isLoading: boolean;
  onClose: () => void;
  inline?: boolean;
};

function PanelBody({
  activeNode,
  detail,
  isLoading,
  onClose,
}: {
  activeNode: LiveNodeReading;
  detail: NodeDetailApiResponse | undefined;
  isLoading: boolean;
  onClose: () => void;
}) {
  const [metric, setMetric] = useState<ChartMetric>("aqi");
  const secondsAgo = useSecondsAgo(activeNode.updatedAt);

  const history = detail?.history ?? [];
  const stats = detail?.stats;
  const statusTheme = STATUS_BADGES[activeNode.status];
  const isOffline = activeNode.status === "Offline" || activeNode.stale;
  const activeMetricOption =
    METRIC_OPTIONS.find((m) => m.key === metric) ?? METRIC_OPTIONS[0];

  const chartColor =
    metric === "aqi"
      ? activeNode.status === "Moderate"
        ? "#eab308"
        : statusColor(activeNode.status)
      : activeMetricOption.color;

  function downloadNodeCsv() {
    if (history.length === 0) return;
    const header =
      "Timestamp,Node,Location,AQI,PM2.5,PM10,Temperature,Humidity,CO2,Status";
    const rows = history.map(
      (pt) =>
        `"${pt.createdAt}","${activeNode.name}","${activeNode.location}",${pt.aqi},${pt.pm25 ?? ""},${pt.pm10 ?? ""},${pt.temperature ?? ""},${pt.humidity ?? ""},${pt.co2 ?? ""},${pt.status}`
    );
    const blob = new Blob([[header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `node-${activeNode.id}-${activeNode.location
      .toLowerCase()
      .replace(/\s+/g, "-")}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const readingCards = [
    {
      label: "PM2.5",
      value: activeNode.pm25,
      unit: "µg/m³",
      icon: Wind,
      tint: "#eaf1ff",
      color: "#3b82f6",
    },
    {
      label: "PM10",
      value: activeNode.pm10,
      unit: "µg/m³",
      icon: Flame,
      tint: "#f1ecff",
      color: "#8b5cf6",
    },
    {
      label: "Temp",
      value: activeNode.temperature,
      unit: "°C",
      icon: Thermometer,
      tint: "#fff1df",
      color: "#f97316",
    },
    {
      label: "Humidity",
      value: activeNode.humidity,
      unit: "%",
      icon: Droplets,
      tint: "#eaf5ff",
      color: "#0ea5e9",
    },
    {
      label: "CO₂",
      value: activeNode.co2,
      unit: "ppm",
      icon: Cloud,
      tint: "#edf1f5",
      color: "#64748b",
    },
  ];

  const minValue = stats?.min[metric] ?? null;
  const maxValue = stats?.max[metric] ?? null;
  const avgValue = stats?.avg[metric] ?? null;
  const peakTimeLabel = stats?.peak.createdAt
    ? formatTooltipTime(stats.peak.createdAt)
    : "—";

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={activeNode.id}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.18 }}
        className="space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-[#eff6ff] px-2.5 py-0.5 text-[11px] font-bold text-[#2563eb]">
              ID #{activeNode.id}
            </span>
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#64748b]">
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
              {isOffline
                ? "Sensor offline"
                : `Live, updated ${secondsAgo ?? 0}s ago`}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close node panel"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-[#e2e8f0] bg-white text-[#64748b] hover:bg-slate-50 hover:text-[#0f172a]"
          >
            <X size={14} />
          </button>
        </div>

        <NodePhoto
          photo={activeNode.photo}
          photoAvailable={activeNode.photoAvailable}
          name={activeNode.name}
          location={activeNode.location}
          status={activeNode.status}
        />

        <div>
          <h2 className="text-[20px] font-bold leading-tight tracking-[-0.4px] text-[#0f172a]">
            {activeNode.name} ·{" "}
            <span className="text-[#2563eb]">{activeNode.location}</span>
          </h2>
          <p className="mt-1 text-[12px] leading-4 text-[#64748b]">
            {activeNode.description}
          </p>
        </div>

        <div
          className="flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3"
          style={{
            backgroundColor: statusTheme.bg,
            borderColor: statusTheme.border,
          }}
        >
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-[#475569]">
              Live AQI
            </div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="text-[32px] font-bold leading-none tracking-[-1px] text-[#0f172a]">
                <CountNumber value={activeNode.aqi} />
              </span>
              <span
                className="rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold"
                style={{ color: statusTheme.text }}
              >
                {activeNode.status}
              </span>
            </div>
          </div>
          <p className="max-w-[165px] text-right text-[11px] leading-4 text-[#475569]">
            {statusTheme.message}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {readingCards.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="flex items-center gap-2 rounded-[12px] border border-[#e8ecf2] bg-white px-2.5 py-2"
              >
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]"
                  style={{ backgroundColor: item.tint }}
                >
                  <Icon size={15} style={{ color: item.color }} />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-medium text-[#64748b]">
                    {item.label}
                  </div>
                  <div className="flex items-baseline gap-0.5">
                    <span className="text-[14px] font-bold leading-tight text-[#0f172a]">
                      <CountNumber value={item.value} />
                    </span>
                    <span className="text-[9px] text-[#94a3b8]">
                      {item.unit}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl border border-[#e8ecf2] bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#0f172a]">
              <Activity size={13} className="text-[#64748b]" />
              <span>Last 24 Hours</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {METRIC_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setMetric(opt.key)}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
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

          <div className="mt-2 h-[130px]">
            {isLoading && history.length === 0 ? (
              <div className="h-full w-full animate-pulse rounded-xl bg-slate-100" />
            ) : history.length === 0 ? (
              <div className="flex h-full items-center justify-center text-[11px] text-[#94a3b8]">
                No readings in the last 24 hours.
              </div>
            ) : (
              <ChartContainer>
                <AreaChart
                  data={history}
                  margin={{ top: 22, right: 14, left: -24, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id={`slideChartFill-${activeNode.id}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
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
                    labelFormatter={(label) => formatTooltipTime(String(label))}
                    formatter={(val) => [
                      `${val ?? "—"}${
                        activeMetricOption.unit ? ` ${activeMetricOption.unit}` : ""
                      }`,
                      activeMetricOption.label,
                    ]}
                    contentStyle={{
                      border: "1px solid #e8ecf2",
                      borderRadius: "10px",
                      fontSize: "11px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey={metric}
                    stroke={chartColor}
                    strokeWidth={2}
                    fill={`url(#slideChartFill-${activeNode.id})`}
                    isAnimationActive={false}
                    connectNulls
                    dot={(dotProps) => (
                      <LastMetricDot
                        key={dotProps.index}
                        cx={dotProps.cx}
                        cy={dotProps.cy}
                        index={dotProps.index}
                        payload={dotProps.payload as NodeHistoryPoint | undefined}
                        totalLength={history.length}
                        metricKey={metric}
                        badgeColor={chartColor}
                      />
                    )}
                  />
                </AreaChart>
              </ChartContainer>
            )}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {[
            { label: "24h Min", value: formatMetricBadge(minValue) },
            { label: "24h Max", value: formatMetricBadge(maxValue) },
            { label: "24h Avg", value: formatMetricBadge(avgValue) },
            { label: "Peak Time", value: peakTimeLabel },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-[#e8ecf2] bg-[#f8fafc] px-2 py-1.5 text-center"
            >
              <div className="text-[10px] font-medium text-[#64748b]">
                {stat.label}
              </div>
              <div className="mt-0.5 text-[12px] font-bold text-[#0f172a]">
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        <div className="flex gap-2 pt-0.5">
          <Link
            href={`/nodes/${activeNode.id}`}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#2563eb] px-3.5 py-2.5 text-[12px] font-semibold text-white shadow-sm transition-colors hover:bg-[#1d4ed8]"
          >
            <span>View full details</span>
            <ArrowUpRight size={14} />
          </Link>
          <button
            type="button"
            onClick={downloadNodeCsv}
            disabled={history.length === 0}
            className="flex items-center justify-center gap-1.5 rounded-full border border-[#e2e8f0] bg-white px-3.5 py-2.5 text-[12px] font-semibold text-[#334155] transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            <Download size={14} />
            <span>CSV</span>
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

function useIsDesktop(): boolean | null {
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return isDesktop;
}

export function NodeSlideOverPanel({
  node,
  detail,
  isLoading,
  onClose,
  inline = false,
}: NodeSlideOverPanelProps) {
  const activeNode = detail?.node ?? node;
  const isDesktop = useIsDesktop();

  if (inline) {
    return (
      <aside
        className="card h-full w-full overflow-y-auto bg-white/95 p-4"
        aria-label="Selected node details"
      >
        {activeNode ? (
          <PanelBody
            activeNode={activeNode}
            detail={detail}
            isLoading={isLoading}
            onClose={onClose}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-[13px] font-medium text-[#64748b]">
            Select a node on the map to view live sensor data
          </div>
        )}
      </aside>
    );
  }

  return (
    <AnimatePresence>
      {activeNode && isDesktop === true && (
        <motion.aside
          key="desktop-panel"
          initial={{ x: 40, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 40, opacity: 0 }}
          transition={{ type: "spring", stiffness: 320, damping: 30 }}
          className="card absolute bottom-3 right-3 top-3 z-30 w-[380px] overflow-y-auto bg-white/95 p-4 shadow-xl backdrop-blur-md"
          aria-label="Selected node details"
        >
          <PanelBody
            activeNode={activeNode}
            detail={detail}
            isLoading={isLoading}
            onClose={onClose}
          />
        </motion.aside>
      )}

      {activeNode && isDesktop === false && (
        <div key="mobile-sheet" className="fixed inset-0 z-50">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/35 backdrop-blur-[1px]"
          />
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-[#e8ecf2] bg-white px-4 pb-6 pt-3 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label="Selected node details"
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#cbd5e1]" />
            <PanelBody
              activeNode={activeNode}
              detail={detail}
              isLoading={isLoading}
              onClose={onClose}
            />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
