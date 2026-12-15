import type { AqiStatus } from "./aqi";

export type MetricKey =
  | "pm25"
  | "pm10"
  | "temperature"
  | "humidity"
  | "co2"
  | "aqi";

export type NodeCounts = {
  total: number;
  good: number;
  moderate: number;
  poor: number;
  offline: number;
};

export type LiveNodeReading = {
  id: number;
  nodeNumber: string;
  name: string;
  location: string;
  description: string;
  photo: string;
  photoAvailable: boolean;
  position3D: [number, number, number];
  mapPosition: { x: number; y: number };
  /** Compatibility aliases */
  x: number;
  y: number;
  aqi: number | null;
  pm25: number | null;
  pm10: number | null;
  temperature: number | null;
  humidity: number | null;
  co2: number | null;
  noise?: number | null;
  status: AqiStatus;
  isLive: boolean;
  stale: boolean;
  updatedAt: string;
};

export type NodeHistoryPoint = {
  createdAt: string;
  time: string;
  aqi: number;
  pm25: number | null;
  pm10: number | null;
  temperature: number | null;
  humidity: number | null;
  co2: number | null;
  noise?: number | null;
  campusAvgAqi?: number;
  status: AqiStatus;
};

export type NodeMetricStats = {
  aqi: number | null;
  pm25: number | null;
  pm10: number | null;
  temperature: number | null;
  humidity: number | null;
  co2: number | null;
};

export type NodeDetailStats = {
  min: NodeMetricStats;
  max: NodeMetricStats;
  avg: NodeMetricStats;
  peak: {
    aqi: number | null;
    createdAt: string | null;
    time: string | null;
  };
  trend1h: NodeMetricStats;
  statusHours: {
    good: number;
    moderate: number;
    poor: number;
  };
};

export type NodesApiResponse = {
  updatedAt: string;
  stale: boolean;
  mode: "single" | "multi";
  hasCampusGlb: boolean;
  nodes: LiveNodeReading[];
  counts: NodeCounts;
};

export type NodeDetailApiResponse = {
  updatedAt: string;
  stale: boolean;
  node: LiveNodeReading;
  campusAvgAqi: number;
  history: NodeHistoryPoint[];
  stats: NodeDetailStats;
};
