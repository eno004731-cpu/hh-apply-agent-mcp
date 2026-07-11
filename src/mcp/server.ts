import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { config } from "../config/env.js";
import { logger } from "../logging/logger.js";
import { registerBrowserTools } from "./registerBrowserTools.js";
import { registerHhTools } from "./registerHhTools.js";
import { toJsonToolResult } from "./toolResult.js";

export async function startMcpServer(): Promise<void> {
  const server = new McpServer({
    name: "browser-control-mcp",
    version: "0.1.0"
  });

  server.registerTool(
    "health_check",
    {
      title: "Health check",
      description: "Check local MCP agent configuration."
    },
    async () =>
      toJsonToolResult({
        ok: true,
        nodeEnv: config.NODE_ENV,
        cdpUrl: config.CDP_URL,
        allowedDomains: config.ALLOWED_DOMAINS,
        browserAllowedDomains: config.BROWSER_ALLOWED_DOMAINS,
        browserDeniedDomains: config.BROWSER_DENIED_DOMAINS,
        browserAllowPrivateNetwork: config.BROWSER_ALLOW_PRIVATE_NETWORK,
        dryRun: config.DRY_RUN,
        requireConfirmation: config.REQUIRE_CONFIRMATION
      })
  );

  registerHhTools(server);
  registerBrowserTools(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info("MCP server started");
}
