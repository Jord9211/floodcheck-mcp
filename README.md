# @jordysupport/floodcheck-mcp

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-jord9211-floodcheck-mcp-88627724/badge.svg)](https://www.tensorblock.co/mcp/servers/github-jord9211-floodcheck-mcp-88627724)

Open-source [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server for **FloodCheck API v3.0** by JordySupport LLC.

Give AI assistants (Claude Desktop, Cursor, Windsurf, Antigravity, custom MCP agents) instant access to US FEMA NFHL flood zones, FIRM panels, LOMA/LOMR map amendments, LiMWA Coastal A flags, USFWS CBRA, FEMA CRS automatic discounts, NOAA/NHC SLOSH storm-surge depths, multi-state evacuation zones, USGS elevation, FEMA NRI tract scores, OpenFEMA disaster history, and batch enrichment.

## Exposed Tools (v3.0)

| Tool | Endpoint | Description |
|---|---|---|
| `floodcheck_zone` | `GET /v1/flood-zone` | FEMA NFHL flood zone by `lat` / `lon` (supports `format: "json" \| "geojson"`) |
| `floodcheck_by_address` | `GET /v1/flood-zone/by-address` | Geocode US address + FEMA NFHL flood zone (`format: "json" \| "geojson"`) |
| `floodcheck_storm_surge` | `GET /v1/storm-surge` | Multi-state hurricane evacuation zone by `address` or `lat`/`lon` (`format`) |
| `floodcheck_surge_depth` | `GET /v1/surge-depth` | NOAA/NHC SLOSH MOM inundation depth (CONUS, PR, USVI, HI, SoCal, Guam, American Samoa) with optional `category` `1..5` (`format`) |
| `floodcheck_risk_summary` | `GET /v1/risk-summary` | Full composite v3.0 risk report + 0-100 score + UI findings (`format`) |
| `floodcheck_batch_risk` | `POST /v1/risk-summary/batch` | Enrich 1-100 addresses or coordinates in one call (`format: "json" \| "geojson"`) |
| `floodcheck_credits` | `GET /v1/credits` | Check remaining non-expiring API credits (free call, zero credit charge) |

## Configuration

### Mode 1: Direct FloodCheck API (Default, Free 25-Credit Trial or Prepaid Credits)

Get a free `25`-credit instant trial API key (no card required) or non-expiring credit pack at `https://floodcheck.us/#developers`.

| Environment Variable | Default | Description |
|---|---|---|
| `FLOODCHECK_API_KEY` | *(required)* | Your FloodCheck API key (`X-API-Key`, `fc_live_...`) |
| `FLOODCHECK_BASE_URL` | `https://api.floodcheck.us` | Direct FloodCheck API gateway URL |

```json
{
  "mcpServers": {
    "floodcheck": {
      "command": "npx",
      "args": ["-y", "@jordysupport/floodcheck-mcp"],
      "env": {
        "FLOODCHECK_API_KEY": "YOUR_FLOODCHECK_API_KEY"
      }
    }
  }
}
```

### Mode 2: RapidAPI Gateway (Secondary)

| Environment Variable | Default | Description |
|---|---|---|
| `FLOODCHECK_RAPIDAPI_KEY` | *(required)* | Your RapidAPI subscription key (`X-RapidAPI-Key`) |
| `FLOODCHECK_RAPIDAPI_HOST` | `floodcheck-api-v1-1.p.rapidapi.com` | RapidAPI host header (`X-RapidAPI-Host`) |
| `FLOODCHECK_BASE_URL` | `https://floodcheck-api-v1-1.p.rapidapi.com` | RapidAPI gateway URL |

## Local Build & Test

```bash
npm install
npm run build
npm test
```
