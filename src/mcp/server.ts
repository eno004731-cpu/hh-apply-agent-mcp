import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { config } from "../config/env.js";
import { logger } from "../logging/logger.js";

export async function startMcpServer(): Promise<void> {
  const server = new McpServer({
    name: "hh-apply-agent-mcp",
    version: "0.1.0"
  });

  server.tool("health_check", "Check local MCP agent configuration.", {}, async () => {
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              ok: true,
              nodeEnv: config.NODE_ENV,
              cdpUrl: config.CDP_URL,
              allowedDomains: config.ALLOWED_DOMAINS,
              dryRun: config.DRY_RUN,
              requireConfirmation: config.REQUIRE_CONFIRMATION
            },
            null,
            2
          )
        }
      ]
    };
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info("MCP server started");
}
