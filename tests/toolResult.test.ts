import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { describe, expect, it } from "vitest";

import {
  serializeErrorForLog,
  toErrorToolResult,
  toJsonToolResult
} from "../src/mcp/toolResult.js";

class ErrorWithDetails extends Error {
  readonly details = {
    url: "https://hh.ru/vacancy/1"
  };

  constructor() {
    super("Required vacancy field is missing: title");
    this.name = "VacancyParseError";
  }
}

describe("MCP tool results", () => {
  it("returns JSON text and structured content for successful results", () => {
    const result = toJsonToolResult({
      ok: true,
      value: "healthy"
    });

    expect(JSON.parse(getTextContent(result))).toEqual({
      ok: true,
      value: "healthy"
    });
    expect(result.structuredContent).toEqual({
      ok: true,
      value: "healthy"
    });
    expect(result.isError).toBeUndefined();
  });

  it("returns client-safe error payload without stack trace", () => {
    const result = toErrorToolResult(new ErrorWithDetails());

    expect(result.isError).toBe(true);
    expect(JSON.parse(getTextContent(result))).toEqual({
      ok: false,
      error: {
        name: "VacancyParseError",
        message: "Required vacancy field is missing: title",
        details: {
          url: "https://hh.ru/vacancy/1"
        }
      }
    });
    expect(getTextContent(result)).not.toContain("stack");
  });

  it("keeps stack trace in log serialization", () => {
    const serialized = serializeErrorForLog(new ErrorWithDetails());

    expect(serialized).toMatchObject({
      name: "VacancyParseError",
      message: "Required vacancy field is missing: title",
      details: {
        url: "https://hh.ru/vacancy/1"
      }
    });
    expect(serialized.stack).toEqual(expect.any(String));
  });
});

function getTextContent(result: CallToolResult): string {
  const firstContentBlock = result.content[0];

  if (!firstContentBlock || firstContentBlock.type !== "text") {
    throw new Error("Expected first tool result content block to be text.");
  }

  return firstContentBlock.text;
}
