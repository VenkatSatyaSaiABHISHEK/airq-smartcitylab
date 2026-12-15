"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Globe, Map as MapIcon } from "lucide-react";
import { statusColor } from "@/lib/aqi";
import {
  DEFAULT_REAL_POSITIONS,
  KIET_REAL_CENTER,
  type RealPinMap,
} from "@/lib/node-positions";
import type { LiveNodeReading } from "@/lib/nodes";
import { useNodePositions } from "@/lib/useLiveData";

const BADGE_COLORS: Record<string, { bg: string; text: string }> = {
  Good: { bg: "#dcfce7", text: "#15803d" },
  Moderate: { bg: "#fef9c3", text: "#a16207" },
  Poor: { bg: "#fee2e2", text: "#dc2626" },
  Offline: { bg: "#f1f5f9", text: "#64748b" },
};

type RealCampusMapProps = {
  nodes: LiveNodeReading[];
  selectedNodeId: number | null;
  onSelectNode: (nodeId: number) => void;
  draftRealPins?: RealPinMap;
  onMapClick?: (lat: number, lng: number) => void;
};

export default function RealCampusMap({
  nodes,
  selectedNodeId,
  onSelectNode,
  draftRealPins,
  onMapClick,
}: RealCampusMapProps) {
  const { data: positionsData } = useNodePositions();
  const realPins = draftRealPins ?? positionsData?.real ?? DEFAULT_REAL_POSITIONS;
  const onMapClickRef = useRef(onMapClick);
  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const [tileStyle, setTileStyle] = useState<"street" | "satellite">("street");

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: KIET_REAL_CENTER,
      zoom: 18,
      zoomControl: false,
      attributionControl: true,
    });

    map.on("click", (e: L.LeafletMouseEvent) => {
      if (onMapClickRef.current) {
        onMapClickRef.current(
          Math.round(e.latlng.lat * 100000) / 100000,
          Math.round(e.latlng.lng * 100000) / 100000
        );
      }
    });

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const streetLayer = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }
    ).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileLayerRef.current = streetLayer;
    markersLayerRef.current = markersLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const url =
      tileStyle === "satellite"
        ? "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

    const attribution =
      tileStyle === "satellite"
        ? "&copy; Esri World Imagery"
        : "&copy; OpenStreetMap contributors";

    tileLayerRef.current = L.tileLayer(url, {
      attribution,
      maxZoom: 19,
    }).addTo(map);
  }, [tileStyle]);

  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;

    layer.clearLayers();

    for (const node of nodes) {
      const pin = realPins[String(node.id)];
      const coords: [number, number] = pin
        ? [pin.lat, pin.lng]
        : KIET_REAL_CENTER;
      const color = statusColor(node.status);
      const badge = BADGE_COLORS[node.status] ?? BADGE_COLORS.Offline;
      const isSelected = selectedNodeId === node.id;
      const isOffline = node.status === "Offline";
      const aqiText = isOffline ? "Off" : String(node.aqi ?? "—");

      const html = `
        <div style="transform:translate(-50%,-100%);display:flex;flex-direction:column;align-items:center;cursor:pointer;">
          <div style="min-width:104px;background:rgba(255,255,255,0.95);backdrop-filter:blur(8px);border:${isSelected ? "2px solid #2563eb" : "1px solid rgba(226,232,240,0.95)"};border-radius:12px;padding:6px 9px;box-shadow:0 8px 20px rgba(15,23,42,0.14);font-family:system-ui,sans-serif;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;line-height:1;">
              <span style="display:flex;align-items:center;gap:5px;">
                <span style="width:7px;height:7px;border-radius:9999px;background:${color};display:inline-block;"></span>
                <span style="font-size:10px;font-weight:700;color:#64748b;letter-spacing:0.04em;white-space:nowrap;">NODE ${node.id}</span>
              </span>
              <span style="background:${badge.bg};color:${badge.text};border-radius:9999px;padding:2px 6px;font-size:10px;font-weight:700;">${aqiText}</span>
            </div>
            <div style="margin-top:4px;font-size:11.5px;font-weight:700;color:#0f172a;white-space:nowrap;">${node.location}</div>
          </div>
          <div style="width:1.5px;height:8px;background:rgba(100,116,139,0.6);"></div>
          <div style="width:10px;height:10px;border-radius:9999px;background:${color};border:2px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,0.3);"></div>
        </div>
      `;

      const icon = L.divIcon({
        className: "",
        html,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker(coords, { icon });
      marker.on("click", () => onSelectNode(node.id));
      marker.addTo(layer);
    }
  }, [nodes, realPins, selectedNodeId, onSelectNode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);
    return () => clearTimeout(timer);
  }, [selectedNodeId]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl bg-[#eef4fb]">
      <div ref={containerRef} className="h-full w-full" />

      {/* Open-Source Map Layer Switcher */}
      <div className="absolute left-3 top-3 z-[400] flex items-center gap-1 rounded-full border border-slate-200/80 bg-white/92 p-1 shadow-sm backdrop-blur-md">
        <button
          type="button"
          onClick={() => setTileStyle("street")}
          className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
            tileStyle === "street"
              ? "bg-[#2563eb] text-white"
              : "text-[#475569] hover:bg-slate-100"
          }`}
        >
          <MapIcon size={12} />
          <span>Street Map</span>
        </button>
        <button
          type="button"
          onClick={() => setTileStyle("satellite")}
          className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
            tileStyle === "satellite"
              ? "bg-[#2563eb] text-white"
              : "text-[#475569] hover:bg-slate-100"
          }`}
        >
          <Globe size={12} />
          <span>Satellite</span>
        </button>
      </div>
    </div>
  );
}
