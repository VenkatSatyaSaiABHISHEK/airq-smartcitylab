export type KtopEnvNode = {
  envSuffix: string;
  rawNodeNumber: string;
  nodeId: number | null;
  maskedApiKey: string;
  keyEnvName: string;
  nodeEnvName: string;
};

/**
 * Extracts a numeric node ID from strings like "A003", "N04", "3", "NODE-12".
 */
export function parseKtopNodeNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const digits = raw.replace(/\D+/g, "");
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Reads all ADMIN_PIN, ADMIN_PIN_2, ADMINPIN2, etc. values from process.env.
 */
export function getConfiguredAdminPins(): string[] {
  const pins = new Set<string>();
  for (const [key, value] of Object.entries(process.env)) {
    if (/^ADMIN_?PIN(_?\d+)?$/i.test(key) && value && value.trim().length > 0) {
      pins.add(value.trim());
    }
  }
  if (pins.size === 0) {
    pins.add("31012005");
  }
  return Array.from(pins);
}

function maskKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 12) return "••••••••";
  return `${trimmed.slice(0, 14)}…${trimmed.slice(-4)}`;
}

export type KtopEnvNodeSecret = {
  envSuffix: string;
  rawNodeNumber: string;
  nodeId: number;
  apiKey: string;
  keyEnvName: string;
  nodeEnvName: string;
};

/**
 * Scans process.env for complete KTOP_READ_API_KEY[_N] + KTOP_NODE_NUMBER[_N] pairs
 * for server-side telemetry fetching.
 */
export function getConfiguredKtopNodeSecrets(): KtopEnvNodeSecret[] {
  const entries = new Map<
    string,
    { apiKey?: string; keyEnvName?: string; rawNode?: string; nodeEnvName?: string }
  >();

  for (const [key, value] of Object.entries(process.env)) {
    if (!value || !value.trim()) continue;

    const apiMatch =
      key.match(/^KTOP_READ_API_KEY(?:_(\d+))?$/i) ??
      key.match(/^KTOP_(\d+)_READ_API_KEY$/i);
    if (apiMatch) {
      const suffix = apiMatch[1] ?? "1";
      const cur = entries.get(suffix) ?? {};
      cur.apiKey = value.trim();
      cur.keyEnvName = key;
      entries.set(suffix, cur);
      continue;
    }

    const nodeMatch =
      key.match(/^KTOP_NODE_NUMBER(?:_(\d+))?$/i) ??
      key.match(/^KTOP_(\d+)_NODE_NUMBER$/i);
    if (nodeMatch) {
      const suffix = nodeMatch[1] ?? "1";
      const cur = entries.get(suffix) ?? {};
      cur.rawNode = value.trim();
      cur.nodeEnvName = key;
      entries.set(suffix, cur);
    }
  }

  const usedIds = new Set<number>();
  const result: KtopEnvNodeSecret[] = [];
  const sorted = Array.from(entries.entries()).sort(
    (a, b) => Number(a[0]) - Number(b[0])
  );

  for (const [suffix, item] of sorted) {
    if (!item.apiKey || !item.rawNode) continue;
    let nodeId = parseKtopNodeNumber(item.rawNode) ?? Number(suffix);
    if (!Number.isFinite(nodeId) || nodeId <= 0 || usedIds.has(nodeId)) {
      nodeId = 1;
      while (usedIds.has(nodeId)) nodeId += 1;
    }
    usedIds.add(nodeId);

    result.push({
      envSuffix: suffix,
      rawNodeNumber: item.rawNode,
      nodeId,
      apiKey: item.apiKey,
      keyEnvName:
        item.keyEnvName ??
        `KTOP_READ_API_KEY${suffix === "1" ? "" : `_${suffix}`}`,
      nodeEnvName:
        item.nodeEnvName ??
        `KTOP_NODE_NUMBER${suffix === "1" ? "" : `_${suffix}`}`,
    });
  }

  return result;
}

/**
 * Scans process.env for KTOP_READ_API_KEY[_N] and KTOP_NODE_NUMBER[_N]
 * (as well as KTOP_N_READ_API_KEY / KTOP_N_NODE_NUMBER) pairs.
 */
export function getConfiguredKtopNodes(): KtopEnvNode[] {
  const entries = new Map<
    string,
    { apiKey?: string; keyEnvName?: string; rawNode?: string; nodeEnvName?: string }
  >();

  for (const [key, value] of Object.entries(process.env)) {
    if (!value || !value.trim()) continue;

    const apiMatch =
      key.match(/^KTOP_READ_API_KEY(?:_(\d+))?$/i) ??
      key.match(/^KTOP_(\d+)_READ_API_KEY$/i);
    if (apiMatch) {
      const suffix = apiMatch[1] ?? "1";
      const cur = entries.get(suffix) ?? {};
      cur.apiKey = value.trim();
      cur.keyEnvName = key;
      entries.set(suffix, cur);
      continue;
    }

    const nodeMatch =
      key.match(/^KTOP_NODE_NUMBER(?:_(\d+))?$/i) ??
      key.match(/^KTOP_(\d+)_NODE_NUMBER$/i);
    if (nodeMatch) {
      const suffix = nodeMatch[1] ?? "1";
      const cur = entries.get(suffix) ?? {};
      cur.rawNode = value.trim();
      cur.nodeEnvName = key;
      entries.set(suffix, cur);
    }
  }

  const result: KtopEnvNode[] = [];
  for (const [suffix, item] of entries.entries()) {
    if (!item.apiKey && !item.rawNode) continue;
    result.push({
      envSuffix: suffix,
      rawNodeNumber: item.rawNode ?? "—",
      nodeId: parseKtopNodeNumber(item.rawNode),
      maskedApiKey: item.apiKey ? maskKey(item.apiKey) : "Missing API key",
      keyEnvName: item.keyEnvName ?? `KTOP_READ_API_KEY${suffix === "1" ? "" : `_${suffix}`}`,
      nodeEnvName: item.nodeEnvName ?? `KTOP_NODE_NUMBER${suffix === "1" ? "" : `_${suffix}`}`,
    });
  }

  return result.sort((a, b) => Number(a.envSuffix) - Number(b.envSuffix));
}
