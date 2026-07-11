import { randomUUID } from "node:crypto";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import {
  prepareAttachCoverLetter,
  submitAttachCoverLetter
} from "../application/attachCoverLetterFlow.js";
import { responseExecutionModes } from "../application/confirmationTokenStore.js";
import { inspectVacancy } from "../application/inspectVacancyFlow.js";
import {
  prepareRequiredCoverLetterResponse,
  submitRequiredCoverLetterResponse
} from "../application/requiredCoverLetterResponseFlow.js";
import {
  prepareResponseWithCoverLetter,
  submitResponseWithCoverLetter
} from "../application/responseWithCoverLetterFlow.js";
import { logger } from "../logging/logger.js";
import { serializeErrorForLog, toErrorToolResult, toJsonToolResult } from "./toolResult.js";

export function registerHhTools(server: McpServer): void {
  server.registerTool(
    "inspect_vacancy",
    {
      title: "Inspect hh.ru vacancy",
      description:
        "Open an allowlisted hh.ru vacancy URL through Chrome CDP, verify session/page, and return parsed vacancy details.",
      inputSchema: { url: z.string().url() }
    },
    async ({ url }) => {
      const toolLogger = createToolLogger("inspect_vacancy", { url });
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
        return toJsonToolResult({ ok: true, ...result });
      } catch (error) {
        return fail(toolLogger, "inspect_vacancy", error);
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
      const tool = "prepare_required_cover_letter_response";
      const toolLogger = createToolLogger(tool, { url });
      toolLogger.info(`${tool} started`);

      try {
        const result = await prepareRequiredCoverLetterResponse({ url, coverLetter });
        toolLogger.info(
          {
            vacancyId: result.preview.vacancyId,
            coverLetterHash: result.preview.coverLetterHash,
            expiresAt: result.expiresAt
          },
          `${tool} succeeded`
        );
        return toJsonToolResult({ ok: true, ...result });
      } catch (error) {
        return fail(toolLogger, tool, error);
      }
    }
  );

  server.registerTool(
    "submit_required_cover_letter_response",
    {
      title: "Submit required cover letter response",
      description:
        "Consume a one-time confirmation token, fill the confirmed required cover letter, and submit once unless DRY_RUN is enabled.",
      inputSchema: { confirmationToken: z.string().uuid() }
    },
    async ({ confirmationToken }) => {
      const tool = "submit_required_cover_letter_response";
      const toolLogger = createToolLogger(tool);
      toolLogger.info(`${tool} started`);

      try {
        const result = await submitRequiredCoverLetterResponse(confirmationToken);
        toolLogger.info(
          {
            vacancyId: result.vacancyId,
            status: result.status,
            dryRun: result.status === "dry_run_completed"
          },
          `${tool} succeeded`
        );
        return toJsonToolResult({ ok: true, ...result });
      } catch (error) {
        return fail(toolLogger, tool, error);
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
      const tool = "prepare_attach_cover_letter";
      const toolLogger = createToolLogger(tool, { url });
      toolLogger.info(`${tool} started`);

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
            : { vacancyId: result.vacancyId, status: result.status },
          `${tool} succeeded`
        );
        return toJsonToolResult({ ok: true, ...result });
      } catch (error) {
        return fail(toolLogger, tool, error);
      }
    }
  );

  server.registerTool(
    "submit_attach_cover_letter",
    {
      title: "Submit cover letter attachment",
      description:
        "Consume a one-time token, fill the confirmed cover letter for an existing response, and send it once unless DRY_RUN is enabled.",
      inputSchema: { confirmationToken: z.string().uuid() }
    },
    async ({ confirmationToken }) => {
      const tool = "submit_attach_cover_letter";
      const toolLogger = createToolLogger(tool);
      toolLogger.info(`${tool} started`);

      try {
        const result = await submitAttachCoverLetter(confirmationToken);
        toolLogger.info(
          {
            vacancyId: result.vacancyId,
            status: result.status,
            dryRun: result.status === "dry_run_completed"
          },
          `${tool} succeeded`
        );
        return toJsonToolResult({ ok: true, ...result });
      } catch (error) {
        return fail(toolLogger, tool, error);
      }
    }
  );

  server.registerTool(
    "prepare_response_with_cover_letter",
    {
      title: "Prepare response with cover letter",
      description:
        "Validate an optional-cover-letter vacancy and create a one-time confirmation token without clicking the response button.",
      inputSchema: {
        url: z.string().url(),
        coverLetter: z.string().trim().min(1).max(10_000),
        executionMode: z.enum(responseExecutionModes).default("full")
      }
    },
    async ({ url, coverLetter, executionMode }) => {
      const tool = "prepare_response_with_cover_letter";
      const toolLogger = createToolLogger(tool, { url, executionMode });
      toolLogger.info(`${tool} started`);

      try {
        const result = await prepareResponseWithCoverLetter({ url, coverLetter, executionMode });
        toolLogger.info(
          result.status === "prepared"
            ? {
                vacancyId: result.preview.vacancyId,
                status: result.status,
                coverLetterHash: result.preview.coverLetterHash,
                expiresAt: result.expiresAt
              }
            : result.status === "required_cover_letter"
              ? {
                  vacancyId: result.requiredResponse.preview.vacancyId,
                  status: result.status,
                  coverLetterHash: result.requiredResponse.preview.coverLetterHash,
                  expiresAt: result.requiredResponse.expiresAt
                }
              : { vacancyId: result.vacancyId, status: result.status },
          `${tool} succeeded`
        );
        return toJsonToolResult({ ok: true, ...result });
      } catch (error) {
        return fail(toolLogger, tool, error);
      }
    }
  );

  server.registerTool(
    "submit_response_with_cover_letter",
    {
      title: "Submit response with cover letter",
      description:
        "Consume a one-time token and execute the confirmed response in one page. DRY_RUN never clicks the response button.",
      inputSchema: { confirmationToken: z.string().uuid() }
    },
    async ({ confirmationToken }) => {
      const tool = "submit_response_with_cover_letter";
      const toolLogger = createToolLogger(tool);
      toolLogger.info(`${tool} started`);

      try {
        const result = await submitResponseWithCoverLetter(confirmationToken);
        toolLogger.info(
          { vacancyId: result.vacancyId, status: result.status, submitted: result.submitted },
          `${tool} succeeded`
        );
        return toJsonToolResult({ ok: true, ...result });
      } catch (error) {
        return fail(toolLogger, tool, error);
      }
    }
  );
}

function createToolLogger(tool: string, context: Record<string, unknown> = {}) {
  return logger.child({ requestId: randomUUID(), tool, ...context });
}

function fail(toolLogger: ReturnType<typeof createToolLogger>, tool: string, error: unknown) {
  toolLogger.error({ error: serializeErrorForLog(error) }, `${tool} failed`);
  return toErrorToolResult(error);
}
