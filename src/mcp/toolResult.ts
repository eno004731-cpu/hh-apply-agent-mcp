import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

type SerializedError = {
  name: string;
  message: string;
  details?: Record<string, unknown>;
  cause?: SerializedError;
};

export type ErrorToolPayload = {
  ok: false;
  error: SerializedError;
};

export function toJsonToolResult(value: Record<string, unknown>): CallToolResult {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(value, null, 2)
      }
    ],
    structuredContent: value
  };
}

export function toErrorToolResult(error: unknown): CallToolResult {
  const payload: ErrorToolPayload = {
    ok: false,
    error: serializeErrorForClient(error)
  };

  return {
    isError: true,
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2)
      }
    ],
    structuredContent: payload as unknown as Record<string, unknown>
  };
}

export function serializeErrorForLog(error: unknown): Record<string, unknown> {
  if (error instanceof Error) {
    const serialized: Record<string, unknown> = {
      name: error.name,
      message: error.message,
      stack: error.stack
    };

    const cause = getErrorCause(error);
    if (cause) {
      serialized.cause = serializeErrorForLog(cause);
    }

    const details = getErrorDetails(error);
    if (details) {
      serialized.details = details;
    }

    return serialized;
  }

  return {
    name: "UnknownError",
    message: String(error)
  };
}

function serializeErrorForClient(error: unknown): SerializedError {
  if (error instanceof Error) {
    const serialized: SerializedError = {
      name: error.name,
      message: error.message
    };

    const cause = getErrorCause(error);
    if (cause) {
      serialized.cause = serializeErrorForClient(cause);
    }

    const details = getErrorDetails(error);
    if (details) {
      serialized.details = details;
    }

    return serialized;
  }

  return {
    name: "UnknownError",
    message: String(error)
  };
}

function getErrorCause(error: Error): unknown {
  return "cause" in error ? error.cause : undefined;
}

function getErrorDetails(error: Error): Record<string, unknown> | undefined {
  if (!("details" in error)) {
    return undefined;
  }

  const details = error.details;

  if (details && typeof details === "object" && !Array.isArray(details)) {
    return details as Record<string, unknown>;
  }

  return undefined;
}
