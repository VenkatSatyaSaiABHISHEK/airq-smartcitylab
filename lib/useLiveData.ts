"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import type { AqiStatus } from "@/lib/aqi";
import type {
  LiveNodeReading,
  NodeCounts,
  NodeDetailApiResponse,
  NodeHistoryPoint,
  NodesApiResponse,
} from "@/lib/nodes";
import {
  DEFAULT_NODE_POSITIONS,
  type NodePositionsStore,
} from "@/lib/node-positions";

export type LiveSummary = {
  avgAqi: number;
  avgPm25: number | null;
  avgPm10: number | null;
  temperature: number | null;
  humidity: number | null;
  co2: number | null;
  noise: number | null;
  overallStatus: AqiStatus;
  counts: NodeCounts;
};

export type LiveDashboardData = {
  updatedAt: string;
  stale: boolean;
  demo?: boolean;
  latest: {
    createdAt: string;
    aqi: number;
    pm25: number | null;
    pm10: number | null;
    temperature: number | null;
    humidity: number | null;
    co2: number | null;
    noise: number | null;
    status: AqiStatus;
  };
  history: NodeHistoryPoint[];
  nodes: LiveNodeReading[];
  summary: LiveSummary;
};

const fetcher = async <T>(url: string): Promise<T> => {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status}`);
  }
  return res.json() as Promise<T>;
};

const LIVE_SWR_OPTIONS = {
  refreshInterval: 15000,
  keepPreviousData: true,
  revalidateOnFocus: true,
} as const;

export function useNodes() {
  return useSWR<NodesApiResponse>("/api/nodes", fetcher<NodesApiResponse>, LIVE_SWR_OPTIONS);
}

export function useNodeDetail(nodeId: number | null) {
  return useSWR<NodeDetailApiResponse>(
    nodeId ? `/api/nodes/${nodeId}` : null,
    fetcher<NodeDetailApiResponse>,
    LIVE_SWR_OPTIONS
  );
}

export function useLiveData() {
  const nodesQuery = useNodes();
  const liveQuery = useSWR<LiveDashboardData>(
    "/api/live",
    fetcher<LiveDashboardData>,
    LIVE_SWR_OPTIONS
  );

  const syncedData = useMemo(() => {
    if (!liveQuery.data) return undefined;
    if (!nodesQuery.data) return liveQuery.data;

    return {
      ...liveQuery.data,
      nodes: nodesQuery.data.nodes,
      summary: {
        ...liveQuery.data.summary,
        counts: nodesQuery.data.counts,
      },
    };
  }, [liveQuery.data, nodesQuery.data]);

  return {
    ...liveQuery,
    data: syncedData,
  };
}

export function useNodePositions() {
  return useSWR<NodePositionsStore>(
    "/api/nodes/positions",
    fetcher<NodePositionsStore>,
    {
      fallbackData: DEFAULT_NODE_POSITIONS,
      revalidateOnFocus: true,
    }
  );
}

export function useSecondsAgo(isoTimestamp: string | undefined): number | null {
  const [secondsAgo, setSecondsAgo] = useState<number | null>(null);

  useEffect(() => {
    if (!isoTimestamp) {
      setSecondsAgo(null);
      return;
    }

    const compute = () => {
      const ts = Date.parse(isoTimestamp);
      if (Number.isNaN(ts)) {
        setSecondsAgo(null);
        return;
      }
      setSecondsAgo(Math.max(0, Math.floor((Date.now() - ts) / 1000)));
    };

    compute();
    const id = setInterval(compute, 1000);
    return () => clearInterval(id);
  }, [isoTimestamp]);

  return secondsAgo;
}
