import { randomUUID } from "node:crypto";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

import {
  prepareAttachCoverLetter,
  submitAttachCoverLetter
} from "../application/attachCoverLetterFlow.js";
import { inspectVacancy } from "../application/inspectVacancyFlow.js";
import {
  prepareRequiredCoverLetterResponse,
  submitRequiredCoverLetterResponse
} from "../application/requiredCoverLetterResponseFlow.js";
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

  server.registerTool(
    "prepare_required_cover_letter_response",
    {
      title: "Prepare required cover letter response",
      description:
        "Validate an hh.ru vacancy that requires a cover letter and create a one-time confirmation token without opening or submitting the response form.",
      inputSchema: {
        url: z.string().url(),
        coverLetter: z.string().trim().min(1).max(10_000)
      }
    },
    async ({ url, coverLetter }) => {
      const requestId = randomUUID();
      const toolLogger = logger.child({
        requestId,
        tool: "prepare_required_cover_letter_response",
        url
      });

      toolLogger.info("prepare_required_cover_letter_response started");

      try {
        const result = await prepareRequiredCoverLetterResponse({ url, coverLetter });

        toolLogger.info(
          {
            vacancyId: result.preview.vacancyId,
            coverLetterHash: result.preview.coverLetterHash,
            expiresAt: result.expiresAt
          },
          "prepare_required_cover_letter_response succeeded"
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
          "prepare_required_cover_letter_response failed"
        );

        return toErrorToolResult(error);
      }
    }
  );

  server.registerTool(
    "submit_required_cover_letter_response",
    {
      title: "Submit required cover letter response",
      description:
        "Consume a one-time confirmation token, fill the confirmed required cover letter, and submit once unless DRY_RUN is enabled.",
      inputSchema: {
        confirmationToken: z.string().uuid()
      }
    },
    async ({ confirmationToken }) => {
      const requestId = randomUUID();
      const toolLogger = logger.child({
        requestId,
        tool: "submit_required_cover_letter_response"
      });

      toolLogger.info("submit_required_cover_letter_response started");

      try {
        const result = await submitRequiredCoverLetterResponse(confirmationToken);

        toolLogger.info(
          {
            vacancyId: result.vacancyId,
            status: result.status,
            dryRun: result.status === "dry_run_completed"
          },
          "submit_required_cover_letter_response succeeded"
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
          "submit_required_cover_letter_response failed"
        );

        return toErrorToolResult(error);
      }
    }
  );

  server.registerTool(
    "prepare_attach_cover_letter",
    {
      title: "Prepare cover letter attachment",
      description:
        "Validate an already submitted hh.ru response and create a one-time token for attaching the confirmed cover letter without clicking the attachment button.",
      inputSchema: {
        url: z.string().url(),
        coverLetter: z.string().trim().min(1).max(10_000)
      }
    },
    async ({ url, coverLetter }) => {
      const requestId = randomUUID();
      const toolLogger = logger.child({
        requestId,
        tool: "prepare_attach_cover_letter",
        url
      });

      toolLogger.info("prepare_attach_cover_letter started");

      try {
        const result = await prepareAttachCoverLetter({ url, coverLetter });

        toolLogger.info(
          result.status === "prepared"
            ? {
                vacancyId: result.preview.vacancyId,
                status: result.status,
                coverLetterHash: result.preview.coverLetterHash,
                expiresAt: result.expiresAt
              }
            : {
                vacancyId: result.vacancyId,
                status: result.status
              },
          "prepare_attach_cover_letter succeeded"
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
          "prepare_attach_cover_letter failed"
        );

        return toErrorToolResult(error);
      }
    }
  );

  server.registerTool(
    "submit_attach_cover_letter",
    {
      title: "Submit cover letter attachment",
      description:
        "Consume a one-time token, fill the confirmed cover letter for an existing response, and send it once unless DRY_RUN is enabled.",
      inputSchema: {
        confirmationToken: z.string().uuid()
      }
    },
    async ({ confirmationToken }) => {
      const requestId = randomUUID();
      const toolLogger = logger.child({
        requestId,
        tool: "submit_attach_cover_letter"
      });

      toolLogger.info("submit_attach_cover_letter started");

      try {
        const result = await submitAttachCoverLetter(confirmationToken);

        toolLogger.info(
          {
            vacancyId: result.vacancyId,
            status: result.status,
            dryRun: result.status === "dry_run_completed"
          },
          "submit_attach_cover_letter succeeded"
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
          "submit_attach_cover_letter failed"
        );

        return toErrorToolResult(error);
      }
    }
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info("MCP server started");
}
