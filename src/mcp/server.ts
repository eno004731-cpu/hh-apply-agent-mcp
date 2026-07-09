import { randomUUID } from "node:crypto";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import { inspectVacancy } from "../application/inspectVacancyFlow.js";
import { config } from "../config/env.js";
import { logger } from "../logging/logger.js";
import { serializeErrorForLog, toErrorToolResult, toJsonToolResult } from "./toolResult.js";

export async function startMcpServer(): Promise<void> {
  const server = new McpServer({
    name: "hh-apply-agent-mcp",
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
        dryRun: config.DRY_RUN,
        requireConfirmation: config.REQUIRE_CONFIRMATION
      })
  );

  server.registerTool(
    "inspect_vacancy",
    {
      title: "Inspect hh.ru vacancy",
      description:
        "Open an allowlisted hh.ru vacancy URL through Chrome CDP, verify session/page, and return parsed vacancy details.",
      inputSchema: {
        url: z.string().url()
      }
    },
    async ({ url }) => {
      const requestId = randomUUID();
      const toolLogger = logger.child({ requestId, tool: "inspect_vacancy", url });

      toolLogger.info("inspect_vacancy started");

      try {
        const result = await inspectVacancy(url);

        toolLogger.info(
          {
            finalUrl: result.vacancy.url,
            vacancyId: result.vacancy.vacancyId,
            employerId: result.vacancy.employerId
          },
          "inspect_vacancy succeeded"
        );

        return toJsonToolResult({
          ok: true,
          ...result
        });
      } catch (error) {
        toolLogger.error(
          {
            error: serializeErrorForLog(error)
          },
          "inspect_vacancy failed"
        );

        return toErrorToolResult(error);
      }
    }
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info("MCP server started");
}
