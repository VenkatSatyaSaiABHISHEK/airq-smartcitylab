import fs from "node:fs";
import path from "node:path";
import {
  getConfiguredKtopNodeSecrets,
  type KtopEnvNodeSecret,
} from "./admin-env";
import { getAqiStatus, getCombinedAqi, type AqiStatus } from "./aqi";
import {
  DEFAULT_NODE_POSITIONS,
  type NodePositionsStore,
} from "./node-positions";
import type {
  LiveNodeReading,
  NodeCounts,
  NodeDetailApiResponse,
  NodeDetailStats,
  NodeHistoryPoint,
  NodeMetricStats,
  NodesApiResponse,
} from "./nodes";

const KTOP_API_BASE = "https://ktop.kietscl.tech/api/public/v1";
const POSITIONS_FILE = path.join(process.cwd(), "lib", "node-positions.json");
const STALE_THRESHOLD_MS = 15 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

type KtopNodeMeta = {
  node_number?: string;
  name?: string;
  location?: string;
  category?: { name?: string; slug?: string } | null;
  status?: string;
  update_interval_seconds?: number;
  last_seen_at?: string;
};

type KtopReadingData = {
  pm2_5?: number | string | null;
  pm25?: number | string | null;
  pm10?: number | string | null;
  temperature?: number | string | null;
  temp?: number | string | null;
  humidity?: number | string | null;
  co2?: number | string | null;
  noise?: number | string | null;
};

type KtopReadingItem = {
  entry_id?: number;
  timestamp?: string;
  data?: KtopReadingData;
};

type KtopNodeResponse = {
  success?: boolean;
  node?: KtopNodeMeta;
  latest?: KtopReadingItem | null;
  readings?: KtopReadingItem[];
};

type KtopReadingsResponse = {
  success?: boolean;
  node?: KtopNodeMeta;
  readings?: KtopReadingItem[];
};

type CachedNodePayload = {
  reading: LiveNodeReading;
  history: NodeHistoryPoint[];
};

const lastGoodNodeCache = new Map<string, CachedNodePayload>();

function checkPublicFileExists(relativePath: string): boolean {
  try {
    const clean = relativePath.replace(/^\/+/, "");
    return fs.existsSync(path.join(process.cwd(), "public", clean));
  } catch {
    return false;
  }
}

function readNodePositionsSync(): NodePositionsStore {
  try {
    const raw = fs.readFileSync(POSITIONS_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<NodePositionsStore>;
    return {
      campus: { ...DEFAULT_NODE_POSITIONS.campus, ...(parsed.campus ?? {}) },
      explore: { ...DEFAULT_NODE_POSITIONS.explore, ...(parsed.explore ?? {}) },
      real: { ...DEFAULT_NODE_POSITIONS.real, ...(parsed.real ?? {}) },
    };
  } catch {
    return DEFAULT_NODE_POSITIONS;
  }
}

function parseNum(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number.parseFloat(String(value));
  return Number.isFinite(num) ? num : null;
}

function roundMetric(value: number | null, decimals = 1): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function formatTimeLabel(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function parseKtopReadingPoint(item: KtopReadingItem): NodeHistoryPoint | null {
  if (!item || typeof item.timestamp !== "string" || !item.data) return null;
  const pm25 = roundMetric(parseNum(item.data.pm2_5 ?? item.data.pm25), 1);
  const pm10 = roundMetric(parseNum(item.data.pm10), 1);
  const temperature = roundMetric(
    parseNum(item.data.temperature ?? item.data.temp),
    1
  );
  const humidity = roundMetric(parseNum(item.data.humidity), 0);
  const co2 = roundMetric(parseNum(item.data.co2), 0);
  const noise = roundMetric(parseNum(item.data.noise), 1);

  if (
    pm25 === null &&
    pm10 === null &&
    temperature === null &&
    humidity === null &&
    co2 === null
  ) {
    return null;
  }

  const aqi = getCombinedAqi(pm25, pm10);
  return {
    createdAt: item.timestamp,
    time: formatTimeLabel(item.timestamp),
    aqi,
    pm25,
    pm10,
    temperature,
    humidity,
    co2,
    noise,
    status: getAqiStatus(aqi),
  };
}

function getPinForNode(
  nodeId: number,
  nodeNumber: string,
  positions: NodePositionsStore
): { x: number; y: number } {
  const byNumber = positions.campus[nodeNumber];
  if (byNumber) return byNumber;
  const byId = positions.campus[String(nodeId)];
  if (byId) return byId;
  return { x: 50, y: 50 };
}

function mapPinTo3D(pin: { x: number; y: number }): [number, number, number] {
  const x3d = Math.round((((pin.x - 50) / 50) * 7.5) * 100) / 100;
  const z3d = Math.round((((pin.y - 50) / 50) * 4.5) * 100) / 100;
  return [x3d, 0, z3d];
}

async function fetchKtopNodeLive(
  secret: KtopEnvNodeSecret,
  positions: NodePositionsStore
): Promise<CachedNodePayload> {
  const encodedNode = encodeURIComponent(secret.rawNodeNumber);
  const headers = {
    "x-api-key": secret.apiKey,
  };

  const [nodeRes, readingsRes] = await Promise.all([
    fetch(`${KTOP_API_BASE}/nodes/${encodedNode}`, {
      headers,
      cache: "no-store",
    }),
    fetch(`${KTOP_API_BASE}/nodes/${encodedNode}/readings?limit=100`, {
      headers,
      cache: "no-store",
    }),
  ]);

  if (!nodeRes.ok) {
    throw new Error(`KTOP node ${secret.rawNodeNumber} HTTP ${nodeRes.status}`);
  }

  const nodeJson = (await nodeRes.json()) as KtopNodeResponse;
  if (!nodeJson?.success || !nodeJson.node) {
    throw new Error(`Invalid KTOP response for ${secret.rawNodeNumber}`);
  }

  const readingsJson = readingsRes.ok
    ? ((await readingsRes.json()) as KtopReadingsResponse)
    : null;

  const rawReadings =
    readingsJson?.readings && readingsJson.readings.length > 0
      ? readingsJson.readings
      : nodeJson.readings ?? (nodeJson.latest ? [nodeJson.latest] : []);

  const history = rawReadings
    .map(parseKtopReadingPoint)
    .filter((pt): pt is NodeHistoryPoint => pt !== null)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  const latestPoint = nodeJson.latest
    ? parseKtopReadingPoint(nodeJson.latest)
    : history[history.length - 1] ?? null;

  const meta = nodeJson.node;
  const nodeNumber = meta.node_number ?? secret.rawNodeNumber;
  const displayName = meta.name?.trim() || `Node ${nodeNumber}`;
  const location = meta.location?.trim() || `Location ${nodeNumber}`;
  const categoryName = meta.category?.name?.trim() || "Outdoor Air Quality";
  const updatedAt =
    latestPoint?.createdAt ?? meta.last_seen_at ?? new Date().toISOString();

  const ageMs = Date.now() - Date.parse(updatedAt);
  const isApiOffline =
    typeof meta.status === "string" && meta.status.toLowerCase() === "offline";
  const stale =
    isApiOffline || !latestPoint || (!Number.isNaN(ageMs) && ageMs > STALE_THRESHOLD_MS);

  const status: AqiStatus =
    isApiOffline || !latestPoint ? "Offline" : latestPoint.status;

  const pin = getPinForNode(secret.nodeId, nodeNumber, positions);
  const photoRel = `/nodes/node-${secret.nodeId}.jpg`;

  const reading: LiveNodeReading = {
    id: secret.nodeId,
    nodeNumber,
    name: displayName,
    location,
    description: `${categoryName} telemetry node (${nodeNumber}) at ${location}.`,
    photo: photoRel,
    photoAvailable: checkPublicFileExists(photoRel),
    position3D: mapPinTo3D(pin),
    mapPosition: pin,
    x: pin.x,
    y: pin.y,
    aqi: latestPoint ? latestPoint.aqi : null,
    pm25: latestPoint ? latestPoint.pm25 : null,
    pm10: latestPoint ? latestPoint.pm10 : null,
    temperature: latestPoint ? latestPoint.temperature : null,
    humidity: latestPoint ? latestPoint.humidity : null,
    co2: latestPoint ? latestPoint.co2 : null,
    noise: latestPoint ? latestPoint.noise ?? null : null,
    status,
    isLive: true,
    stale,
    updatedAt,
  };

  const payload = { reading, history };
  lastGoodNodeCache.set(secret.rawNodeNumber, payload);
  return payload;
}

export function computeNodeCounts(nodes: LiveNodeReading[]): NodeCounts {
  const counts: NodeCounts = {
    total: nodes.length,
    good: 0,
    moderate: 0,
    poor: 0,
    offline: 0,
  };

  for (const node of nodes) {
    if (node.status === "Good" || node.status === "Satisfactory") counts.good += 1;
    else if (node.status === "Moderate") counts.moderate += 1;
    else if (
      node.status === "Poor" ||
      node.status === "Very Poor" ||
      node.status === "Severe"
    ) {
      counts.poor += 1;
    } else counts.offline += 1;
  }

  return counts;
}

function roundAvg(values: Array<number | null | undefined>, decimals = 0): number | null {
  const valid = values.filter(
    (v): v is number => v !== null && v !== undefined && Number.isFinite(v)
  );
  if (valid.length === 0) return null;
  const avg = valid.reduce((sum, v) => sum + v, 0) / valid.length;
  const factor = 10 ** decimals;
  return Math.round(avg * factor) / factor;
}

function roundMedian(values: Array<number | null | undefined>, decimals = 1): number | null {
  const valid = values
    .filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  const median =
    valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
  const factor = 10 ** decimals;
  return Math.round(median * factor) / factor;
}

/**
 * Logarithmic sound-energy average for decibel (dB) readings across nodes:
 * L_campus = 10 * log10((1 / N) * sum(10^(L_i / 10)))
 */
function roundLogDbAvg(values: Array<number | null | undefined>, decimals = 1): number | null {
  const valid = values.filter(
    (v): v is number => v !== null && v !== undefined && Number.isFinite(v) && v > 0
  );
  if (valid.length === 0) return null;
  const meanEnergy =
    valid.reduce((sum, db) => sum + 10 ** (db / 10), 0) / valid.length;
  const avgDb = 10 * Math.log10(meanEnergy);
  const factor = 10 ** decimals;
  return Math.round(avgDb * factor) / factor;
}

/**
 * Computes the single campus-wide summary from all active ENV nodes using
 * Hybrid Smart-Campus aggregation:
 * - Median PM2.5, PM10, Temperature, Humidity (outlier-safe across N nodes)
 * - Logarithmic energy average for Noise (dB)
 * - India CPCB NAQI applied to campus PM2.5 & PM10
 */
export function computeCampusSummary(nodes: LiveNodeReading[]) {
  const counts = computeNodeCounts(nodes);
  const onlineNodes = nodes.filter(
    (n) => n.status !== "Offline" && (n.pm25 !== null || n.pm10 !== null || n.aqi !== null)
  );
  const source = onlineNodes.length > 0 ? onlineNodes : nodes;

  const avgPm25 = roundMedian(source.map((n) => n.pm25), 1);
  const avgPm10 = roundMedian(source.map((n) => n.pm10), 1);
  const avgAqi =
    avgPm25 !== null || avgPm10 !== null
      ? getCombinedAqi(avgPm25, avgPm10)
      : roundMedian(source.map((n) => n.aqi), 0) ?? 0;

  const validAqis = source
    .map((n) => n.aqi)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const peakAqi = validAqis.length > 0 ? Math.max(...validAqis) : 0;

  const overallStatus: AqiStatus =
    nodes.length === 0 || onlineNodes.length === 0 ? "Offline" : getAqiStatus(avgAqi);

  return {
    avgAqi,
    peakAqi,
    avgPm25,
    avgPm10,
    temperature: roundMedian(source.map((n) => n.temperature), 1),
    humidity: roundMedian(source.map((n) => n.humidity), 0),
    co2: roundMedian(source.map((n) => n.co2), 0),
    noise: roundLogDbAvg(source.map((n) => n.noise), 1),
    overallStatus,
    counts,
  };
}

function computeStatValues(
  values: Array<number | null>,
  decimals = 1
): { min: number | null; max: number | null; avg: number | null } {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (valid.length === 0) return { min: null, max: null, avg: null };
  const factor = 10 ** decimals;
  const min = Math.round(Math.min(...valid) * factor) / factor;
  const max = Math.round(Math.max(...valid) * factor) / factor;
  const avg =
    Math.round((valid.reduce((s, v) => s + v, 0) / valid.length) * factor) / factor;
  return { min, max, avg };
}

function findPointOneHourAgo(
  history: NodeHistoryPoint[],
  refIso: string
): NodeHistoryPoint | null {
  if (history.length === 0) return null;
  const refTs = Date.parse(refIso);
  if (Number.isNaN(refTs)) return history[0];
  const targetTs = refTs - ONE_HOUR_MS;

  let closest: NodeHistoryPoint | null = null;
  let minDiff = Infinity;
  for (const pt of history) {
    const ts = Date.parse(pt.createdAt);
    if (Number.isNaN(ts)) continue;
    const diff = Math.abs(ts - targetTs);
    if (diff < minDiff) {
      minDiff = diff;
      closest = pt;
    }
  }
  return closest;
}

function diffMetric(
  current: number | null,
  previous: number | null,
  decimals = 0
): number | null {
  if (current === null || previous === null) return null;
  const factor = 10 ** decimals;
  return Math.round((current - previous) * factor) / factor;
}

export function computeNodeStats(
  history: NodeHistoryPoint[],
  current?: LiveNodeReading
): NodeDetailStats {
  const aqiStats = computeStatValues(history.map((h) => h.aqi), 0);
  const pm25Stats = computeStatValues(history.map((h) => h.pm25), 1);
  const pm10Stats = computeStatValues(history.map((h) => h.pm10), 1);
  const tempStats = computeStatValues(history.map((h) => h.temperature), 1);
  const humStats = computeStatValues(history.map((h) => h.humidity), 0);
  const co2Stats = computeStatValues(history.map((h) => h.co2), 0);

  let peakPoint: NodeHistoryPoint | null = null;
  for (const pt of history) {
    if (!peakPoint || pt.aqi > peakPoint.aqi) {
      peakPoint = pt;
    }
  }

  let goodCount = 0;
  let moderateCount = 0;
  let poorCount = 0;
  for (const pt of history) {
    if (pt.status === "Good") goodCount += 1;
    else if (pt.status === "Moderate") moderateCount += 1;
    else if (pt.status === "Poor") poorCount += 1;
  }
  const totalPts = Math.max(1, goodCount + moderateCount + poorCount);

  const lastPt = history[history.length - 1];
  const refIso = current?.updatedAt ?? lastPt?.createdAt ?? "";
  const prev1h = refIso ? findPointOneHourAgo(history, refIso) : null;

  const trend1h: NodeMetricStats = {
    aqi: diffMetric(current?.aqi ?? lastPt?.aqi ?? null, prev1h?.aqi ?? null, 0),
    pm25: diffMetric(current?.pm25 ?? lastPt?.pm25 ?? null, prev1h?.pm25 ?? null, 1),
    pm10: diffMetric(current?.pm10 ?? lastPt?.pm10 ?? null, prev1h?.pm10 ?? null, 1),
    temperature: diffMetric(
      current?.temperature ?? lastPt?.temperature ?? null,
      prev1h?.temperature ?? null,
      1
    ),
    humidity: diffMetric(
      current?.humidity ?? lastPt?.humidity ?? null,
      prev1h?.humidity ?? null,
      0
    ),
    co2: diffMetric(current?.co2 ?? lastPt?.co2 ?? null, prev1h?.co2 ?? null, 0),
  };

  return {
    min: {
      aqi: aqiStats.min,
      pm25: pm25Stats.min,
      pm10: pm10Stats.min,
      temperature: tempStats.min,
      humidity: humStats.min,
      co2: co2Stats.min,
    },
    max: {
      aqi: aqiStats.max,
      pm25: pm25Stats.max,
      pm10: pm10Stats.max,
      temperature: tempStats.max,
      humidity: humStats.max,
      co2: co2Stats.max,
    },
    avg: {
      aqi: aqiStats.avg,
      pm25: pm25Stats.avg,
      pm10: pm10Stats.avg,
      temperature: tempStats.avg,
      humidity: humStats.avg,
      co2: co2Stats.avg,
    },
    peak: {
      aqi: peakPoint ? peakPoint.aqi : null,
      createdAt: peakPoint ? peakPoint.createdAt : null,
      time: peakPoint ? peakPoint.time : null,
    },
    trend1h,
    statusHours: {
      good: Math.round((goodCount / totalPts) * 24 * 10) / 10,
      moderate: Math.round((moderateCount / totalPts) * 24 * 10) / 10,
      poor: Math.round((poorCount / totalPts) * 24 * 10) / 10,
    },
  };
}

export async function getAllNodesLive(): Promise<{
  response: NodesApiResponse;
  histories: Map<number, NodeHistoryPoint[]>;
}> {
  const secrets = getConfiguredKtopNodeSecrets();
  const positions = readNodePositionsSync();
  const histories = new Map<number, NodeHistoryPoint[]>();
  const nodes: LiveNodeReading[] = [];

  const settled = await Promise.allSettled(
    secrets.map((secret) => fetchKtopNodeLive(secret, positions))
  );

  settled.forEach((result, idx) => {
    const secret = secrets[idx];
    if (result.status === "fulfilled") {
      nodes.push(result.value.reading);
      histories.set(result.value.reading.id, result.value.history);
      return;
    }

    const cached = lastGoodNodeCache.get(secret.rawNodeNumber);
    if (cached) {
      nodes.push({
        ...cached.reading,
        status: "Offline",
        stale: true,
      });
      histories.set(cached.reading.id, cached.history);
      return;
    }

    const pin = getPinForNode(secret.nodeId, secret.rawNodeNumber, positions);
    const photoRel = `/nodes/node-${secret.nodeId}.jpg`;
    nodes.push({
      id: secret.nodeId,
      nodeNumber: secret.rawNodeNumber,
      name: `Node ${secret.rawNodeNumber}`,
      location: "Unavailable",
      description: `KTOP telemetry node (${secret.rawNodeNumber}).`,
      photo: photoRel,
      photoAvailable: checkPublicFileExists(photoRel),
      position3D: mapPinTo3D(pin),
      mapPosition: pin,
      x: pin.x,
      y: pin.y,
      aqi: null,
      pm25: null,
      pm10: null,
      temperature: null,
      humidity: null,
      co2: null,
      noise: null,
      status: "Offline",
      isLive: false,
      stale: true,
      updatedAt: new Date().toISOString(),
    });
    histories.set(secret.nodeId, []);
  });

  const primary = nodes[0];
  const counts = computeNodeCounts(nodes);

  const response: NodesApiResponse = {
    updatedAt: primary?.updatedAt ?? new Date().toISOString(),
    stale: nodes.length === 0 ? true : nodes.every((n) => n.stale),
    mode: nodes.length > 1 ? "multi" : "single",
    hasCampusGlb: checkPublicFileExists("models/campus.glb"),
    nodes,
    counts,
  };

  return { response, histories };
}

function attachCampusAverage(
  history: NodeHistoryPoint[],
  allNodes: LiveNodeReading[],
  allHistories: Map<number, NodeHistoryPoint[]>
): { enriched: NodeHistoryPoint[]; campusAvgAqi: number } {
  const campusSummary = computeCampusSummary(allNodes);
  const campusAvgAqi = campusSummary.avgAqi;
  const allSeries = Array.from(allHistories.values()).filter((pts) => pts.length > 0);

  const enriched = history.map((pt, idx) => {
    const pm25Bucket: number[] = [];
    const pm10Bucket: number[] = [];
    for (const nodePts of allSeries) {
      const mappedIdx = Math.min(
        nodePts.length - 1,
        Math.round((idx / Math.max(1, history.length - 1)) * (nodePts.length - 1))
      );
      const sample = nodePts[mappedIdx];
      if (sample.pm25 !== null) pm25Bucket.push(sample.pm25);
      if (sample.pm10 !== null) pm10Bucket.push(sample.pm10);
    }

    const avgPm25 = roundAvg(pm25Bucket, 1);
    const avgPm10 = roundAvg(pm10Bucket, 1);
    const pointCampusAvg =
      avgPm25 !== null || avgPm10 !== null
        ? getCombinedAqi(avgPm25, avgPm10)
        : campusAvgAqi;

    return {
      ...pt,
      campusAvgAqi: pointCampusAvg,
    };
  });

  return { enriched, campusAvgAqi };
}

export async function getNodeDetailLive(
  nodeId: number
): Promise<NodeDetailApiResponse | null> {
  const { response, histories } = await getAllNodesLive();
  const node = response.nodes.find((n) => n.id === nodeId);
  if (!node) return null;

  const rawHistory = histories.get(nodeId) ?? [];
  const { enriched, campusAvgAqi } = attachCampusAverage(
    rawHistory,
    response.nodes,
    histories
  );

  return {
    updatedAt: node.updatedAt,
    stale: node.stale,
    node,
    campusAvgAqi,
    history: enriched,
    stats: computeNodeStats(enriched, node),
  };
}
