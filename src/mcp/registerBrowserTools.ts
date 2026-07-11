import { randomUUID } from "node:crypto";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { createBrowserControlService } from "../browser-control/createBrowserControlService.js";
import { browserRisks } from "../browser-control/types.js";
import { logger } from "../logging/logger.js";
import { serializeErrorForLog, toErrorToolResult, toJsonToolResult } from "./toolResult.js";

const targetSchema = z.discriminatedUnion("by", [
  z.object({ by: z.literal("ref"), value: z.string().min(1).max(200) }),
  z.object({ by: z.literal("testId"), value: z.string().min(1).max(500) }),
  z.object({
    by: z.literal("role"),
    role: z.string().min(1).max(50),
    name: z.string().min(1).max(500).optional(),
    exact: z.boolean().optional()
  }),
  z.object({
    by: z.literal("label"),
    value: z.string().min(1).max(500),
    exact: z.boolean().optional()
  }),
  z.object({
    by: z.literal("placeholder"),
    value: z.string().min(1).max(500),
    exact: z.boolean().optional()
  }),
  z.object({
    by: z.literal("text"),
    value: z.string().min(1).max(1_000),
    exact: z.boolean().optional()
  }),
  z.object({ by: z.literal("css"), value: z.string().min(1).max(2_000) })
]);

const riskSchema = z.enum(browserRisks).optional();

export function registerBrowserTools(server: McpServer): void {
  const service = createBrowserControlService();

  server.registerTool(
    "browser_list_pages",
    {
      title: "List Chrome pages",
      description: "List live Chrome tabs using stable CDP target IDs."
    },
    async () => runTool("browser_list_pages", async () => ({ pages: await service.listPages() }))
  );

  server.registerTool(
    "browser_open_page",
    {
      title: "Open browser page",
      description: "Open an allowed public HTTP(S) URL in a new Chrome tab.",
      inputSchema: {
        url: z.string().url(),
        waitUntil: z.enum(["domcontentloaded", "load"]).default("domcontentloaded")
      }
    },
    async ({ url, waitUntil }) =>
      runTool("browser_open_page", async () => service.openPage(url, waitUntil))
  );

  server.registerTool(
    "browser_get_page",
    {
      title: "Get browser page",
      description:
        "Return a bounded semantic snapshot without cookies, storage, hidden inputs, or field values.",
      inputSchema: {
        pageId: z.string().min(1).max(200),
        maxTextLength: z.number().int().min(1).max(20_000).default(20_000)
      }
    },
    async ({ pageId, maxTextLength }) =>
      runTool("browser_get_page", async () => service.getPageSnapshot(pageId, maxTextLength), {
        pageId
      })
  );

  server.registerTool(
    "browser_click",
    {
      title: "Click browser element",
      description:
        "Click a unique visible element. Sensitive and irreversible clicks return a confirmation token; payment actions are blocked.",
      inputSchema: {
        pageId: z.string().min(1).max(200),
        target: targetSchema,
        requestedRisk: riskSchema
      }
    },
    async ({ pageId, target, requestedRisk }) =>
      runTool("browser_click", async () => service.click(pageId, target, requestedRisk), { pageId })
  );

  server.registerTool(
    "browser_fill",
    {
      title: "Fill browser field",
      description:
        "Replace a field value. The value is never logged; sensitive fields require confirmation.",
      inputSchema: {
        pageId: z.string().min(1).max(200),
        target: targetSchema,
        value: z.string().max(100_000),
        requestedRisk: riskSchema
      }
    },
    async ({ pageId, target, value, requestedRisk }) =>
      runTool("browser_fill", async () => service.fill(pageId, target, value, requestedRisk), {
        pageId
      })
  );

  server.registerTool(
    "browser_type",
    {
      title: "Type into browser field",
      description:
        "Append keystrokes to a field. The text is never logged; sensitive fields require confirmation.",
      inputSchema: {
        pageId: z.string().min(1).max(200),
        target: targetSchema,
        text: z.string().max(100_000),
        delayMs: z.number().int().min(0).max(1_000).default(0),
        requestedRisk: riskSchema
      }
    },
    async ({ pageId, target, text, delayMs, requestedRisk }) =>
      runTool(
        "browser_type",
        async () => service.type(pageId, target, text, delayMs, requestedRisk),
        { pageId }
      )
  );

  server.registerTool(
    "browser_close_page",
    {
      title: "Close browser page",
      description: "Close a Chrome tab. Tabs modified through fill/type require confirmation.",
      inputSchema: {
        pageId: z.string().min(1).max(200),
        requestedRisk: riskSchema
      }
    },
    async ({ pageId, requestedRisk }) =>
      runTool("browser_close_page", async () => service.closePage(pageId, requestedRisk), {
        pageId
      })
  );

  server.registerTool(
    "browser_wait_for",
    {
      title: "Wait for browser state",
      description: "Wait for one element, text, or URL condition without changing the page.",
      inputSchema: {
        pageId: z.string().min(1).max(200),
        condition: z.discriminatedUnion("type", [
          z.object({
            type: z.literal("element"),
            target: targetSchema,
            state: z.enum(["visible", "hidden"])
          }),
          z.object({
            type: z.literal("text"),
            value: z.string().min(1).max(1_000),
            state: z.enum(["visible", "hidden"])
          }),
          z.object({
            type: z.literal("url"),
            value: z.string().min(1).max(2_000),
            match: z.enum(["exact", "contains"])
          })
        ]),
        timeoutMs: z.number().int().min(0).max(30_000).default(10_000)
      }
    },
    async ({ pageId, condition, timeoutMs }) =>
      runTool(
        "browser_wait_for",
        async () => {
          await service.waitFor(pageId, condition, timeoutMs);
          return { status: "condition_met", pageId };
        },
        { pageId }
      )
  );

  server.registerTool(
    "browser_screenshot",
    {
      title: "Take browser screenshot",
      description: "Return a PNG screenshot in memory without writing it to disk.",
      inputSchema: {
        pageId: z.string().min(1).max(200),
        fullPage: z.boolean().default(false)
      }
    },
    async ({ pageId, fullPage }) =>
      runScreenshotTool("browser_screenshot", pageId, async () =>
        service.screenshot(pageId, fullPage)
      )
  );

  server.registerTool(
    "browser_execute_confirmed_action",
    {
      title: "Execute confirmed browser action",
      description:
        "Consume a one-time token and execute the exact confirmed action once. Critical payment actions remain blocked.",
      inputSchema: {
        confirmationToken: z.string().uuid()
      }
    },
    async ({ confirmationToken }) =>
      runTool("browser_execute_confirmed_action", async () =>
        service.executeConfirmedAction(confirmationToken)
      )
  );
}

async function runTool(
  tool: string,
  action: () => Promise<Record<string, unknown>>,
  context: Record<string, unknown> = {}
): Promise<CallToolResult> {
  const toolLogger = logger.child({ requestId: randomUUID(), tool, ...context });
  toolLogger.info(`${tool} started`);

  try {
    const result = await action();
    toolLogger.info(
      {
        status: typeof result.status === "string" ? result.status : "succeeded"
      },
      `${tool} succeeded`
    );
    return toJsonToolResult({ ok: true, ...result });
  } catch (error) {
    toolLogger.error({ error: serializeErrorForLog(error) }, `${tool} failed`);
    return toErrorToolResult(error);
  }
}

async function runScreenshotTool(
  tool: string,
  pageId: string,
  action: () => Promise<{ data: string; mimeType: "image/png"; pageId: string; url: string }>
): Promise<CallToolResult> {
  const toolLogger = logger.child({ requestId: randomUUID(), tool, pageId });
  toolLogger.info(`${tool} started`);

  try {
    const result = await action();
    const metadata = { ok: true, pageId: result.pageId, url: result.url };
    toolLogger.info(`${tool} succeeded`);
    return {
      content: [
        { type: "text", text: JSON.stringify(metadata, null, 2) },
        { type: "image", data: result.data, mimeType: result.mimeType }
      ],
      structuredContent: metadata
    };
  } catch (error) {
    toolLogger.error({ error: serializeErrorForLog(error) }, `${tool} failed`);
    return toErrorToolResult(error);
  }
}
