import { createHash, randomUUID } from "node:crypto";

import {
  ConfirmationTokenAlreadyUsedError,
  ConfirmationTokenPurposeMismatchError,
  ExpiredConfirmationTokenError,
  InvalidConfirmationTokenError
} from "./requiredCoverLetterResponseErrors.js";

const DEFAULT_TOKEN_TTL_MS = 10 * 60 * 1_000;

export const confirmationPurposes = [
  "required_response",
  "attach_after_response",
  "response_with_cover_letter"
] as const;

export type ConfirmationPurpose = (typeof confirmationPurposes)[number];

export const responseExecutionModes = ["full", "start_only"] as const;

export type ResponseExecutionMode = (typeof responseExecutionModes)[number];

type BaseCoverLetterConfirmationDraft = Readonly<{
  vacancyId: string;
  url: string;
  coverLetter: string;
  coverLetterHash: string;
}>;

export type CoverLetterConfirmationDraft =
  | (BaseCoverLetterConfirmationDraft & {
      purpose: "required_response" | "attach_after_response";
    })
  | (BaseCoverLetterConfirmationDraft & {
      purpose: "response_with_cover_letter";
      executionMode: ResponseExecutionMode;
    });

export type CreatedConfirmationToken = {
  confirmationToken: string;
  expiresAt: string;
  draft: CoverLetterConfirmationDraft;
};

type BaseCreateConfirmationTokenInput = {
  vacancyId: string;
  url: string;
  coverLetter: string;
};

export type CreateConfirmationTokenInput =
  | (BaseCreateConfirmationTokenInput & {
      purpose: "required_response" | "attach_after_response";
    })
  | (BaseCreateConfirmationTokenInput & {
      purpose: "response_with_cover_letter";
      executionMode: ResponseExecutionMode;
    });

export interface ConfirmationTokenStore {
  create(input: CreateConfirmationTokenInput): CreatedConfirmationToken;
  consume(
    confirmationToken: string,
    expectedPurpose: ConfirmationPurpose
  ): CoverLetterConfirmationDraft;
}

type PendingTokenEntry = {
  status: "pending";
  expiresAtMs: number;
  purgeAtMs: number;
  draft: CoverLetterConfirmationDraft;
};

type UsedTokenEntry = {
  status: "used";
  expiresAtMs: number;
  purgeAtMs: number;
};

type ExpiredTokenEntry = {
  status: "expired";
  expiresAtMs: number;
  purgeAtMs: number;
};

type TokenEntry = PendingTokenEntry | UsedTokenEntry | ExpiredTokenEntry;

type ConfirmationTokenStoreOptions = {
  ttlMs?: number;
  now?: () => number;
  generateToken?: () => string;
};

export class InMemoryConfirmationTokenStore implements ConfirmationTokenStore {
  private readonly entries = new Map<string, TokenEntry>();
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly generateToken: () => string;

  constructor(options: ConfirmationTokenStoreOptions = {}) {
    this.ttlMs = options.ttlMs ?? DEFAULT_TOKEN_TTL_MS;
    this.now = options.now ?? Date.now;
    this.generateToken = options.generateToken ?? randomUUID;

    if (!Number.isSafeInteger(this.ttlMs) || this.ttlMs <= 0) {
      throw new Error("Confirmation token TTL must be a positive integer.");
    }
  }

  create(input: CreateConfirmationTokenInput): CreatedConfirmationToken {
    const nowMs = this.now();
    this.cleanup(nowMs);

    const confirmationToken = this.createUniqueToken();
    const expiresAtMs = nowMs + this.ttlMs;
    const draft: CoverLetterConfirmationDraft =
      input.purpose === "response_with_cover_letter"
        ? Object.freeze({
            ...input,
            coverLetterHash: hashCoverLetter(input.coverLetter)
          })
        : Object.freeze({
            ...input,
            coverLetterHash: hashCoverLetter(input.coverLetter)
          });

    this.entries.set(confirmationToken, {
      status: "pending",
      expiresAtMs,
      purgeAtMs: expiresAtMs + this.ttlMs,
      draft
    });

    return {
      confirmationToken,
      expiresAt: new Date(expiresAtMs).toISOString(),
      draft
    };
  }

  consume(
    confirmationToken: string,
    expectedPurpose: ConfirmationPurpose
  ): CoverLetterConfirmationDraft {
    const entry = this.entries.get(confirmationToken);

    if (!entry) {
      throw new InvalidConfirmationTokenError();
    }

    if (entry.status === "used") {
      throw new ConfirmationTokenAlreadyUsedError();
    }

    if (entry.status === "expired") {
      throw new ExpiredConfirmationTokenError(new Date(entry.expiresAtMs).toISOString());
    }

    if (entry.draft.purpose !== expectedPurpose) {
      throw new ConfirmationTokenPurposeMismatchError(expectedPurpose, entry.draft.purpose);
    }

    const nowMs = this.now();

    if (nowMs >= entry.expiresAtMs) {
      this.entries.set(confirmationToken, {
        status: "expired",
        expiresAtMs: entry.expiresAtMs,
        purgeAtMs: entry.purgeAtMs
      });

      throw new ExpiredConfirmationTokenError(new Date(entry.expiresAtMs).toISOString());
    }

    const draft = entry.draft;

    this.entries.set(confirmationToken, {
      status: "used",
      expiresAtMs: entry.expiresAtMs,
      purgeAtMs: entry.purgeAtMs
    });

    return draft;
  }

  private createUniqueToken(): string {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const token = this.generateToken();

      if (!this.entries.has(token)) {
        return token;
      }
    }

    throw new Error("Could not generate a unique confirmation token.");
  }

  private cleanup(nowMs: number): void {
    for (const [token, entry] of this.entries) {
      if (entry.purgeAtMs <= nowMs) {
        this.entries.delete(token);
      }
    }
  }
}

export function hashCoverLetter(coverLetter: string): string {
  return createHash("sha256").update(coverLetter, "utf8").digest("hex");
}

export const confirmationTokenStore = new InMemoryConfirmationTokenStore();
