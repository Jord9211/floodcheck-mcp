import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  DEFAULT_API_BASE_URL,
  DEFAULT_RAILWAY_BASE_URL,
  DEFAULT_RAPIDAPI_BASE_URL,
  DEFAULT_RAPIDAPI_HOST,
  resolveFloodCheckConfig,
} from "../dist/config.js";
import { createFloodCheckServer } from "../dist/server.js";

interface RecordedRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
}

function createMockFetch(
  recorded: RecordedRequest[],
  status = 200,
  responseBody: unknown = { ok: true, meta: { version: "3.0.0" } }
): typeof globalThis.fetch {
  return async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const rawHeaders = init?.headers ?? {};
    const headers: Record<string, string> = {};
    if (rawHeaders instanceof Headers) {
      rawHeaders.forEach((v, k) => {
        headers[k.toLowerCase()] = v;
      });
    } else if (Array.isArray(rawHeaders)) {
      for (const [k, v] of rawHeaders) {
        headers[k.toLowerCase()] = v;
      }
    } else {
      for (const [k, v] of Object.entries(rawHeaders)) {
        if (v !== undefined) headers[k.toLowerCase()] = String(v);
      }
    }

    recorded.push({
      url,
      method: init?.method ?? "GET",
      headers,
      body: typeof init?.body === "string" ? init.body : undefined,
    });

    return new Response(JSON.stringify(responseBody), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  };
}

async function connectTestClient(options: {
  env: Record<string, string | undefined>;
  fetch: typeof globalThis.fetch;
}) {
  const server = createFloodCheckServer(options);
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

describe("floodcheck-mcp config resolution", () => {
  it("defaults to direct api.floodcheck.us mode when FLOODCHECK_API_KEY is set", () => {
    const cfg = resolveFloodCheckConfig({
      FLOODCHECK_API_KEY: "fc_live_test_key",
    });
    assert.equal(cfg.mode, "api_key");
    assert.equal(cfg.baseUrl, DEFAULT_API_BASE_URL);
    assert.equal(cfg.headers["X-API-Key"], "fc_live_test_key");
    assert.equal(cfg.headers["X-RapidAPI-Key"], undefined);
  });

  it("supports RapidAPI gateway mode when FLOODCHECK_RAPIDAPI_KEY is set", () => {
    const cfg = resolveFloodCheckConfig({
      FLOODCHECK_RAPIDAPI_KEY: "test-rapid-key",
    });
    assert.equal(cfg.mode, "rapidapi");
    assert.equal(cfg.baseUrl, DEFAULT_RAPIDAPI_BASE_URL);
    assert.equal(cfg.headers["X-RapidAPI-Key"], "test-rapid-key");
    assert.equal(cfg.headers["X-RapidAPI-Host"], DEFAULT_RAPIDAPI_HOST);
  });

  it("supports direct Railway mode with FLOODCHECK_APP_SECRET", () => {
    const cfg = resolveFloodCheckConfig({
      FLOODCHECK_BASE_URL: DEFAULT_RAILWAY_BASE_URL,
      FLOODCHECK_APP_SECRET: "test-app-secret",
    });
    assert.equal(cfg.mode, "direct");
    assert.equal(cfg.baseUrl, DEFAULT_RAILWAY_BASE_URL);
    assert.equal(cfg.headers["X-Web-App-Secret"], "test-app-secret");
    assert.equal(cfg.headers["X-RapidAPI-Key"], undefined);
  });

  it("throws when no credentials are set", () => {
    assert.throws(() => resolveFloodCheckConfig({}), /credentials not configured/i);
  });
});

describe("floodcheck-mcp server tools", () => {
  it("lists all 7 v3.0 tools", async () => {
    const recorded: RecordedRequest[] = [];
    const { client, close } = await connectTestClient({
      env: {},
      fetch: createMockFetch(recorded),
    });
    try {
      const result = await client.listTools();
      const names = result.tools.map((t) => t.name).sort();
      assert.deepEqual(names, [
        "floodcheck_batch_risk",
        "floodcheck_by_address",
        "floodcheck_credits",
        "floodcheck_risk_summary",
        "floodcheck_storm_surge",
        "floodcheck_surge_depth",
        "floodcheck_zone",
      ]);
    } finally {
      await close();
    }
  });

  it("executes all 6 tools in RapidAPI mode including GeoJSON format", async () => {
    const recorded: RecordedRequest[] = [];
    const { client, close } = await connectTestClient({
      env: { FLOODCHECK_RAPIDAPI_KEY: "rapid-demo-key" },
      fetch: createMockFetch(recorded, 200, { type: "Feature", meta: { version: "3.0.0" } }),
    });

    try {
      const r1 = await client.callTool({
        name: "floodcheck_zone",
        arguments: { lat: 26.9298, lon: -82.0454, format: "geojson" },
      });
      assert.equal(r1.isError, undefined);

      const r2 = await client.callTool({
        name: "floodcheck_by_address",
        arguments: { address: "326 W Marion Ave, Punta Gorda, FL 33950" },
      });
      assert.equal(r2.isError, undefined);

      const r3 = await client.callTool({
        name: "floodcheck_storm_surge",
        arguments: { lat: 26.9298, lon: -82.0454, format: "geojson" },
      });
      assert.equal(r3.isError, undefined);

      const r4 = await client.callTool({
        name: "floodcheck_surge_depth",
        arguments: { address: "326 W Marion Ave, Punta Gorda, FL 33950", category: 3 },
      });
      assert.equal(r4.isError, undefined);

      const r5 = await client.callTool({
        name: "floodcheck_risk_summary",
        arguments: { lat: 26.9298, lon: -82.0454, format: "geojson" },
      });
      assert.equal(r5.isError, undefined);

      const r6 = await client.callTool({
        name: "floodcheck_batch_risk",
        arguments: {
          items: [
            { id: "1", address: "326 W Marion Ave, Punta Gorda, FL 33950" },
            { id: "2", lat: 26.9298, lon: -82.0454 },
          ],
          format: "geojson",
        },
      });
      assert.equal(r6.isError, undefined);

      assert.equal(recorded.length, 6);
      assert.deepEqual(
        recorded.map((r) => new URL(r.url).pathname),
        [
          "/v1/flood-zone",
          "/v1/flood-zone/by-address",
          "/v1/storm-surge",
          "/v1/surge-depth",
          "/v1/risk-summary",
          "/v1/risk-summary/batch",
        ]
      );

      for (const req of recorded) {
        assert.ok(req.url.startsWith(DEFAULT_RAPIDAPI_BASE_URL));
        assert.equal(req.headers["x-rapidapi-key"], "rapid-demo-key");
        assert.equal(req.headers["x-rapidapi-host"], DEFAULT_RAPIDAPI_HOST);
        assert.equal(req.headers["x-web-app-secret"], undefined);
      }

      assert.equal(new URL(recorded[0].url).searchParams.get("format"), "geojson");
      assert.equal(new URL(recorded[1].url).searchParams.get("format"), null);
      assert.equal(new URL(recorded[3].url).searchParams.get("category"), "3");

      const batchBody = JSON.parse(recorded[5].body ?? "{}") as { items: unknown[]; format: string };
      assert.equal(batchBody.format, "geojson");
      assert.equal(batchBody.items.length, 2);
    } finally {
      await close();
    }
  });

  it("sends X-API-Key against api.floodcheck.us in Direct API mode and supports floodcheck_credits", async () => {
    const recorded: RecordedRequest[] = [];
    const { client, close } = await connectTestClient({
      env: { FLOODCHECK_API_KEY: "fc_live_abc123" },
      fetch: createMockFetch(recorded, 200, { risk: { score: 80 }, credits_remaining: 950 }),
    });

    try {
      const res = await client.callTool({
        name: "floodcheck_risk_summary",
        arguments: { address: "80 Broad St, Charleston, SC 29401" },
      });
      assert.equal(res.isError, undefined);

      const creditsRes = await client.callTool({
        name: "floodcheck_credits",
        arguments: {},
      });
      assert.equal(creditsRes.isError, undefined);

      assert.equal(recorded.length, 2);
      assert.ok(recorded[0].url.startsWith(`${DEFAULT_API_BASE_URL}/v1/risk-summary?`));
      assert.equal(recorded[0].headers["x-api-key"], "fc_live_abc123");
      assert.equal(recorded[0].headers["x-rapidapi-key"], undefined);
      assert.equal(recorded[1].url, `${DEFAULT_API_BASE_URL}/v1/credits`);
      assert.equal(recorded[1].headers["x-api-key"], "fc_live_abc123");
    } finally {
      await close();
    }
  });

  it("sends X-Web-App-Secret in Direct Railway mode", async () => {
    const recorded: RecordedRequest[] = [];
    const { client, close } = await connectTestClient({
      env: {
        FLOODCHECK_BASE_URL: DEFAULT_RAILWAY_BASE_URL,
        FLOODCHECK_APP_SECRET: "direct-secret-value",
      },
      fetch: createMockFetch(recorded, 200, { risk: { score: 70 } }),
    });

    try {
      const res = await client.callTool({
        name: "floodcheck_risk_summary",
        arguments: { address: "326 W Marion Ave, Punta Gorda, FL 33950" },
      });
      assert.equal(res.isError, undefined);
      assert.equal(recorded.length, 1);
      assert.ok(recorded[0].url.startsWith(`${DEFAULT_RAILWAY_BASE_URL}/v1/risk-summary?`));
      assert.equal(recorded[0].headers["x-web-app-secret"], "direct-secret-value");
      assert.equal(recorded[0].headers["x-rapidapi-key"], undefined);
    } finally {
      await close();
    }
  });

  it("returns tool error on invalid parameters or missing credentials without calling fetch", async () => {
    const recorded: RecordedRequest[] = [];
    const { client, close } = await connectTestClient({
      env: {},
      fetch: createMockFetch(recorded),
    });

    try {
      const missingCreds = await client.callTool({
        name: "floodcheck_zone",
        arguments: { lat: 26.9, lon: -82.0 },
      });
      assert.equal(missingCreds.isError, true);

      const missingLocation = await client.callTool({
        name: "floodcheck_storm_surge",
        arguments: {},
      });
      assert.equal(missingLocation.isError, true);

      const badBatchItem = await client.callTool({
        name: "floodcheck_batch_risk",
        arguments: { items: [{ id: "bad" }] },
      });
      assert.equal(badBatchItem.isError, true);
      assert.equal(recorded.length, 0);
    } finally {
      await close();
    }
  });

  it("surfaces HTTP 403 error cleanly via isError", async () => {
    const recorded: RecordedRequest[] = [];
    const { client, close } = await connectTestClient({
      env: { FLOODCHECK_RAPIDAPI_KEY: "bad-key" },
      fetch: createMockFetch(recorded, 403, { error: "Forbidden" }),
    });

    try {
      const res = await client.callTool({
        name: "floodcheck_zone",
        arguments: { lat: 26.9, lon: -82.0 },
      });
      assert.equal(res.isError, true);
      assert.ok(Array.isArray(res.content));
      const firstContent = res.content[0] as { type: string; text: string };
      assert.equal(firstContent.type, "text");
      assert.match(firstContent.text, /403/);
    } finally {
      await close();
    }
  });

  it("defaults missing or empty batch item ids to 1-based string indices", async () => {
    const recorded: RecordedRequest[] = [];
    const { client, close } = await connectTestClient({
      env: { FLOODCHECK_RAPIDAPI_KEY: "rapid-demo-key" },
      fetch: createMockFetch(recorded, 200, { results: [] }),
    });

    try {
      const res = await client.callTool({
        name: "floodcheck_batch_risk",
        arguments: {
          items: [
            { address: "326 W Marion Ave, Punta Gorda, FL 33950" },
            { id: "", lat: 26.9298, lon: -82.0454 },
            { id: "custom-3", lat: 27.9506, lon: -82.4572 },
          ],
        },
      });
      assert.equal(res.isError, undefined);
      assert.equal(recorded.length, 1);
      const body = JSON.parse(recorded[0].body ?? "{}") as {
        items: Array<{ id?: string }>;
      };
      assert.equal(body.items[0].id, "1");
      assert.equal(body.items[1].id, "2");
      assert.equal(body.items[2].id, "custom-3");
    } finally {
      await close();
    }
  });
});
