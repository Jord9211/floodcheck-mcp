import { resolveFloodCheckConfig, type FloodCheckMcpConfig } from "./config.js";

export type OutputFormat = "json" | "geojson";

export interface BatchRiskItem {
  id?: string;
  address?: string;
  lat?: number;
  lon?: number;
}

export class FloodCheckHttpError extends Error {
  readonly statusCode: number;
  readonly body: unknown;

  constructor(message: string, statusCode: number, body: unknown) {
    super(message);
    this.name = "FloodCheckHttpError";
    this.statusCode = statusCode;
    this.body = body;
  }
}

export function validateCoords(lat: number, lon: number): void {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new Error(`lat must be between -90 and 90, got ${String(lat)}`);
  }
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new Error(`lon must be between -180 and 180, got ${String(lon)}`);
  }
}

export function resolveLocationQuery(args: {
  address?: string;
  lat?: number;
  lon?: number;
}): URLSearchParams {
  const params = new URLSearchParams();
  if (args.address !== undefined) {
    const trimmed = args.address.trim();
    if (trimmed.length < 5) {
      throw new Error("address must be at least 5 characters long");
    }
    params.set("address", trimmed);
    return params;
  }
  if (args.lat !== undefined && args.lon !== undefined) {
    validateCoords(args.lat, args.lon);
    params.set("lat", String(args.lat));
    params.set("lon", String(args.lon));
    return params;
  }
  throw new Error("Provide either 'address' (at least 5 characters) or both 'lat' and 'lon'.");
}

export class FloodCheckApiClient {
  private readonly env: Record<string, string | undefined>;
  private readonly fetchImpl: typeof globalThis.fetch;
  private readonly timeoutMsOverride?: number;

  constructor(options?: {
    env?: Record<string, string | undefined>;
    fetch?: typeof globalThis.fetch;
    timeoutMs?: number;
  }) {
    this.env = options?.env ?? process.env;
    this.fetchImpl = options?.fetch ?? globalThis.fetch;
    this.timeoutMsOverride = options?.timeoutMs;
  }

  private getConfig(): FloodCheckMcpConfig {
    return resolveFloodCheckConfig(this.env, this.timeoutMsOverride);
  }

  async request(
    method: "GET" | "POST",
    path: string,
    options?: { query?: URLSearchParams; body?: unknown }
  ): Promise<unknown> {
    const config = this.getConfig();
    const qs = options?.query ? options.query.toString() : "";
    const url = `${config.baseUrl}${path}${qs ? `?${qs}` : ""}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);

    try {
      const headers: Record<string, string> = { ...config.headers };
      let payload: string | undefined;
      if (options?.body !== undefined) {
        headers["Content-Type"] = "application/json";
        payload = JSON.stringify(options.body);
      }

      const res = await this.fetchImpl(url, {
        method,
        headers,
        body: payload,
        signal: controller.signal,
      });

      const raw = await res.text();
      let parsed: unknown = raw;
      if (raw.trim().length > 0) {
        try {
          parsed = JSON.parse(raw);
        } catch {
          parsed = raw;
        }
      }

      if (!res.ok) {
        const detail =
          parsed && typeof parsed === "object"
            ? (parsed as Record<string, unknown>).detail ??
              (parsed as Record<string, unknown>).error ??
              (parsed as Record<string, unknown>).message
            : undefined;
        throw new FloodCheckHttpError(
          `FloodCheck API returned HTTP ${res.status}: ${String(detail ?? res.statusText)}`,
          res.status,
          parsed
        );
      }

      return parsed;
    } finally {
      clearTimeout(timer);
    }
  }

  async credits(): Promise<unknown> {
    return this.request("GET", "/v1/credits");
  }

  async floodZone(args: { lat: number; lon: number; format?: OutputFormat }): Promise<unknown> {
    validateCoords(args.lat, args.lon);
    const query = new URLSearchParams({
      lat: String(args.lat),
      lon: String(args.lon),
    });
    if (args.format === "geojson") {
      query.set("format", "geojson");
    }
    return this.request("GET", "/v1/flood-zone", { query });
  }

  async floodZoneByAddress(args: { address: string; format?: OutputFormat }): Promise<unknown> {
    const trimmed = args.address.trim();
    if (trimmed.length < 5) {
      throw new Error("address must be at least 5 characters long");
    }
    const query = new URLSearchParams({ address: trimmed });
    if (args.format === "geojson") {
      query.set("format", "geojson");
    }
    return this.request("GET", "/v1/flood-zone/by-address", { query });
  }

  async stormSurge(args: {
    address?: string;
    lat?: number;
    lon?: number;
    format?: OutputFormat;
  }): Promise<unknown> {
    const query = resolveLocationQuery(args);
    if (args.format === "geojson") {
      query.set("format", "geojson");
    }
    return this.request("GET", "/v1/storm-surge", { query });
  }

  async surgeDepth(args: {
    address?: string;
    lat?: number;
    lon?: number;
    category?: number;
    format?: OutputFormat;
  }): Promise<unknown> {
    const query = resolveLocationQuery(args);
    if (args.category !== undefined) {
      if (!Number.isInteger(args.category) || args.category < 1 || args.category > 5) {
        throw new Error(`category must be an integer between 1 and 5, got ${String(args.category)}`);
      }
      query.set("category", String(args.category));
    }
    if (args.format === "geojson") {
      query.set("format", "geojson");
    }
    return this.request("GET", "/v1/surge-depth", { query });
  }

  async riskSummary(args: {
    address?: string;
    lat?: number;
    lon?: number;
    format?: OutputFormat;
  }): Promise<unknown> {
    const query = resolveLocationQuery(args);
    if (args.format === "geojson") {
      query.set("format", "geojson");
    }
    return this.request("GET", "/v1/risk-summary", { query });
  }

  async batchRisk(args: { items: BatchRiskItem[]; format?: OutputFormat }): Promise<unknown> {
    if (!Array.isArray(args.items) || args.items.length === 0) {
      throw new Error("items must contain at least 1 entry");
    }
    if (args.items.length > 100) {
      throw new Error(`items cannot exceed 100 entries per batch (got ${args.items.length})`);
    }
    const normalizedItems: BatchRiskItem[] = [];
    for (let i = 0; i < args.items.length; i++) {
      const item = args.items[i];
      const hasAddr = typeof item.address === "string" && item.address.trim().length >= 5;
      const hasCoords = item.lat !== undefined && item.lon !== undefined;
      if (!hasAddr && !hasCoords) {
        throw new Error(`items[${i}] must include 'address' (>=5 chars) or both 'lat' and 'lon'`);
      }
      if (hasCoords) {
        validateCoords(item.lat as number, item.lon as number);
      }
      const rawId = item.id as string | number | null | undefined;
      const id = rawId === undefined || rawId === null || rawId === "" ? String(i + 1) : String(rawId);
      normalizedItems.push({ ...item, id });
    }
    return this.request("POST", "/v1/risk-summary/batch", {
      body: {
        items: normalizedItems,
        format: args.format ?? "json",
      },
    });
  }
}
