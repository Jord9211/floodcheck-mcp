#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createFloodCheckServer } from "./server.js";

async function main(): Promise<void> {
  const server = createFloodCheckServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("floodcheck-mcp fatal error:", err);
  process.exit(1);
});
