import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { FloodCheckApiClient, FloodCheckHttpError } from "./client.js";

export interface CreateFloodCheckServerOptions {
  env?: Record<string, string | undefined>;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
}

const formatSchema = z
  .enum(["json", "geojson"])
  .optional()
  .describe("Response format: 'json' (default) or 'geojson' (RFC 7946 Feature/FeatureCollection).");

const readOnlyAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};

function okResult(data: unknown): CallToolResult {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function errorResult(err: unknown): CallToolResult {
  const message =
    err instanceof FloodCheckHttpError
      ? `${err.message}\n${JSON.stringify(err.body)}`
      : err instanceof Error
        ? err.message
        : String(err);
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: message,
      },
    ],
  };
}

export function createFloodCheckServer(options?: CreateFloodCheckServerOptions): McpServer {
  const client = new FloodCheckApiClient(options);

  const server = new McpServer({
    name: "floodcheck-mcp",
    version: "3.0.1",
  });

  server.registerTool(
    "floodcheck_zone",
    {
      title: "FloodCheck Flood Zone (Coordinates)",
      description:
        "Look up the informational FEMA NFHL flood zone screening (Zone, SFHA status, static BFE, vertical datum) for a WGS84 latitude/longitude.",
      inputSchema: {
        lat: z.number().min(-90).max(90).describe("Latitude in WGS84 decimal degrees (-90 to 90)."),
        lon: z.number().min(-180).max(180).describe("Longitude in WGS84 decimal degrees (-180 to 180)."),
        format: formatSchema,
      },
      annotations: readOnlyAnnotations,
    },
    async ({ lat, lon, format }) => {
      try {
        return okResult(await client.floodZone({ lat, lon, format }));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "floodcheck_by_address",
    {
      title: "FloodCheck Flood Zone (By Address)",
      description:
        "Geocode a US street address (US Census Geocoder with Nominatim fallback) and return an informational FEMA NFHL flood zone screening (not an official SFHDF).",
      inputSchema: {
        address: z
          .string()
          .min(5)
          .describe("US street address, e.g. '80 Broad St, Charleston, SC 29401'."),
        format: formatSchema,
      },
      annotations: readOnlyAnnotations,
    },
    async ({ address, format }) => {
      try {
        return okResult(await client.floodZoneByAddress({ address, format }));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "floodcheck_storm_surge",
    {
      title: "FloodCheck Hurricane Evacuation Zone",
      description:
        "Query state/local hurricane storm-surge evacuation zones across supported coastal registries (FL, SC, NC, VA, NYC, MA, TX Upper Gulf). Provide either 'address' or both 'lat' and 'lon'.",
      inputSchema: {
        address: z
          .string()
          .min(5)
          .optional()
          .describe("US street address. Provide either address or lat+lon."),
        lat: z.number().min(-90).max(90).optional().describe("Latitude in WGS84 (-90 to 90)."),
        lon: z.number().min(-180).max(180).optional().describe("Longitude in WGS84 (-180 to 180)."),
        format: formatSchema,
      },
      annotations: readOnlyAnnotations,
    },
    async ({ address, lat, lon, format }) => {
      try {
        return okResult(await client.stormSurge({ address, lat, lon, format }));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "floodcheck_surge_depth",
    {
      title: "FloodCheck NHC SLOSH Surge Depth",
      description:
        "Query NOAA/NHC SLOSH MOM near-worst-case storm-surge inundation depth (in feet above ground) for CONUS, Puerto Rico, USVI, Hawaii, or Southern California. Provide either 'address' or both 'lat' and 'lon'.",
      inputSchema: {
        address: z
          .string()
          .min(5)
          .optional()
          .describe("US street address. Provide either address or lat+lon."),
        lat: z.number().min(-90).max(90).optional().describe("Latitude in WGS84 (-90 to 90)."),
        lon: z.number().min(-180).max(180).optional().describe("Longitude in WGS84 (-180 to 180)."),
        category: z
          .number()
          .int()
          .min(1)
          .max(5)
          .optional()
          .describe("Optional Saffir-Simpson hurricane category (1-5). Omit to return all modeled categories."),
        format: formatSchema,
      },
      annotations: readOnlyAnnotations,
    },
    async ({ address, lat, lon, category, format }) => {
      try {
        return okResult(await client.surgeDepth({ address, lat, lon, category, format }));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "floodcheck_risk_summary",
    {
      title: "FloodCheck Composite Risk Summary",
      description:
        "Full FloodCheck v3.0 composite report: FEMA flood zone, BFE contour fallback, FIRM panel, LOMA/LOMR, LiMWA Coastal A, USFWS CBRA, FEMA CRS automatic discount, SLOSH surge depth, evacuation zone, USGS elevation, FEMA NRI risk score, OpenFEMA disaster history, 0-100 risk score, and insurance findings. Provide either 'address' or both 'lat' and 'lon'.",
      inputSchema: {
        address: z
          .string()
          .min(5)
          .optional()
          .describe("US street address. Provide either address or lat+lon."),
        lat: z.number().min(-90).max(90).optional().describe("Latitude in WGS84 (-90 to 90)."),
        lon: z.number().min(-180).max(180).optional().describe("Longitude in WGS84 (-180 to 180)."),
        format: formatSchema,
      },
      annotations: readOnlyAnnotations,
    },
    async ({ address, lat, lon, format }) => {
      try {
        return okResult(await client.riskSummary({ address, lat, lon, format }));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "floodcheck_batch_risk",
    {
      title: "FloodCheck Batch Risk Summary",
      description:
        "Enrich up to 100 US addresses or coordinates in a single call with deduplication, Census batch geocoding, and per-item error isolation.",
      inputSchema: {
        items: z
          .array(
            z.object({
              id: z.string().optional().describe("Optional caller identifier preserved in output."),
              address: z.string().min(5).optional().describe("US street address."),
              lat: z.number().min(-90).max(90).optional().describe("Latitude in WGS84."),
              lon: z.number().min(-180).max(180).optional().describe("Longitude in WGS84."),
            })
          )
          .min(1)
          .max(100)
          .describe("Array of 1 to 100 locations, each containing 'address' or 'lat'+'lon'."),
        format: formatSchema,
      },
      annotations: readOnlyAnnotations,
    },
    async ({ items, format }) => {
      try {
        return okResult(await client.batchRisk({ items, format }));
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  server.registerTool(
    "floodcheck_credits",
    {
      title: "FloodCheck API Credit Balance",
      description:
        "Check remaining non-expiring API credits for the configured FloodCheck API key (free call, zero credit charge).",
      inputSchema: {},
      annotations: readOnlyAnnotations,
    },
    async () => {
      try {
        return okResult(await client.credits());
      } catch (err) {
        return errorResult(err);
      }
    }
  );

  return server;
}
