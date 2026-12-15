export type AqiStatus =
  | "Good"
  | "Satisfactory"
  | "Moderate"
  | "Poor"
  | "Very Poor"
  | "Severe"
  | "Offline";

/**
 * Indian CPCB National Air Quality Index (NAQI) category from AQI value (0–500).
 */
export function getAqiStatus(aqi: number): Exclude<AqiStatus, "Offline"> {
  if (aqi <= 50) return "Good";
  if (aqi <= 100) return "Satisfactory";
  if (aqi <= 200) return "Moderate";
  if (aqi <= 300) return "Poor";
  if (aqi <= 400) return "Very Poor";
  return "Severe";
}

export function statusColor(status: AqiStatus): string {
  switch (status) {
    case "Good":
      return "#22C55E";
    case "Satisfactory":
      return "#84CC16";
    case "Moderate":
      return "#FACC15";
    case "Poor":
      return "#F97316";
    case "Very Poor":
      return "#EF4444";
    case "Severe":
      return "#991B1B";
    case "Offline":
      return "#94A3B8";
  }
}

/**
 * Compute Indian CPCB NAQI sub-index from PM2.5 concentration (µg/m³).
 * Formula: Ip = [((I_hi - I_lo) / (B_hi - B_lo)) * (Cp - B_lo)] + I_lo
 */
export function getAqiFromPm25(pm25: number): number {
  if (!Number.isFinite(pm25) || pm25 <= 0) return 0;

  const breakpoints = [
    [0, 30, 0, 50],
    [30, 60, 51, 100],
    [60, 90, 101, 200],
    [90, 120, 201, 300],
    [120, 250, 301, 400],
    [250, 500, 401, 500],
  ] as const;

  for (const [bLow, bHigh, iLow, iHigh] of breakpoints) {
    if (pm25 >= bLow && pm25 <= bHigh) {
      return Math.round(((iHigh - iLow) / (bHigh - bLow)) * (pm25 - bLow) + iLow);
    }
  }

  return pm25 > 500 ? 500 : 0;
}

/**
 * Compute Indian CPCB NAQI sub-index from PM10 concentration (µg/m³).
 */
export function getAqiFromPm10(pm10: number): number {
  if (!Number.isFinite(pm10) || pm10 <= 0) return 0;

  const breakpoints = [
    [0, 50, 0, 50],
    [50, 100, 51, 100],
    [100, 250, 101, 200],
    [250, 350, 201, 300],
    [350, 430, 301, 400],
    [430, 600, 401, 500],
  ] as const;

  for (const [bLow, bHigh, iLow, iHigh] of breakpoints) {
    if (pm10 >= bLow && pm10 <= bHigh) {
      return Math.round(((iHigh - iLow) / (bHigh - bLow)) * (pm10 - bLow) + iLow);
    }
  }

  return pm10 > 600 ? 500 : 0;
}

/**
 * Overall Indian CPCB NAQI from PM2.5 and PM10 (governing max sub-index).
 */
export function getCombinedAqi(
  pm25: number | null | undefined,
  pm10: number | null | undefined
): number {
  const aqi25 =
    pm25 !== null && pm25 !== undefined && Number.isFinite(pm25)
      ? getAqiFromPm25(pm25)
      : null;
  const aqi10 =
    pm10 !== null && pm10 !== undefined && Number.isFinite(pm10)
      ? getAqiFromPm10(pm10)
      : null;

  if (aqi25 === null && aqi10 === null) return 0;
  return Math.max(aqi25 ?? 0, aqi10 ?? 0);
}
