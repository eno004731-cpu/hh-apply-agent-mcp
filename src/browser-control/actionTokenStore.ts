import { randomUUID } from "node:crypto";

import {
  BrowserActionTokenAlreadyUsedError,
  ExpiredBrowserActionTokenError,
  InvalidBrowserActionTokenError
} from "./errors.js";
import type { PreparedBrowserAction } from "./types.js";

const DEFAULT_TTL_MS = 2 * 60 * 1_000;

type Entry =
  | {
      status: "pending";
      expiresAtMs: number;
      purgeAtMs: number;
      action: PreparedBrowserAction;
    }
  | { status: "used"; expiresAtMs: number; purgeAtMs: number }
  | { status: "expired"; expiresAtMs: number; purgeAtMs: number };

export type BrowserActionTokenStoreOptions = {
  ttlMs?: number;
  now?: () => number;
  generateToken?: () => string;
};

export class BrowserActionTokenStore {
  private readonly entries = new Map<string, Entry>();
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly generateToken: () => string;

  constructor(options: BrowserActionTokenStoreOptions = {}) {
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
    this.now = options.now ?? Date.now;
    this.generateToken = options.generateToken ?? randomUUID;

    if (!Number.isSafeInteger(this.ttlMs) || this.ttlMs <= 0) {
      throw new Error("Browser action token TTL must be a positive integer.");
    }
  }

  create(action: PreparedBrowserAction): { confirmationToken: string; expiresAt: string } {
    const nowMs = this.now();
    this.cleanup(nowMs);
    const confirmationToken = this.generateUniqueToken();
    const expiresAtMs = nowMs + this.ttlMs;
    this.entries.set(confirmationToken, {
      status: "pending",
      expiresAtMs,
      purgeAtMs: expiresAtMs + this.ttlMs,
      action
    });
    return { confirmationToken, expiresAt: new Date(expiresAtMs).toISOString() };
  }

  consume(confirmationToken: string): PreparedBrowserAction {
    const nowMs = this.now();
    this.cleanup(nowMs);
    const entry = this.entries.get(confirmationToken);

    if (!entry) {
      throw new InvalidBrowserActionTokenError();
    }

    if (entry.status === "used") {
      throw new BrowserActionTokenAlreadyUsedError();
    }

    if (entry.status === "expired" || nowMs >= entry.expiresAtMs) {
      this.entries.set(confirmationToken, {
        status: "expired",
        expiresAtMs: entry.expiresAtMs,
        purgeAtMs: entry.purgeAtMs
      });
      throw new ExpiredBrowserActionTokenError(new Date(entry.expiresAtMs).toISOString());
    }

    this.entries.set(confirmationToken, {
      status: "used",
      expiresAtMs: entry.expiresAtMs,
      purgeAtMs: entry.purgeAtMs
    });
    return entry.action;
  }

  private generateUniqueToken(): string {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const token = this.generateToken();
      if (!this.entries.has(token)) return token;
    }

    throw new Error("Could not generate a unique browser action token.");
  }

  private cleanup(nowMs: number): void {
    for (const [token, entry] of this.entries) {
      if (entry.purgeAtMs <= nowMs) this.entries.delete(token);
    }
  }
}
