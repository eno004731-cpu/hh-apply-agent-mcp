import { describe, expect, it } from "vitest";

import {
  hashCoverLetter,
  InMemoryConfirmationTokenStore
} from "../src/application/confirmationTokenStore.js";
import {
  ConfirmationTokenAlreadyUsedError,
  ConfirmationTokenPurposeMismatchError,
  ExpiredConfirmationTokenError,
  InvalidConfirmationTokenError
} from "../src/application/requiredCoverLetterResponseErrors.js";

const input = {
  purpose: "required_response" as const,
  vacancyId: "134877921",
  url: "https://hh.ru/vacancy/134877921",
  coverLetter: "Одобренное сопроводительное письмо"
};

describe("in-memory confirmation token store", () => {
  it("creates a token bound to the vacancy and cover letter", () => {
    const store = new InMemoryConfirmationTokenStore({
      now: () => Date.UTC(2026, 6, 10, 8, 0, 0),
      generateToken: () => "11111111-1111-4111-8111-111111111111"
    });

    expect(store.create(input)).toEqual({
      confirmationToken: "11111111-1111-4111-8111-111111111111",
      expiresAt: "2026-07-10T08:10:00.000Z",
      draft: {
        ...input,
        coverLetterHash: hashCoverLetter(input.coverLetter)
      }
    });
  });

  it("returns the confirmed draft exactly once", () => {
    const store = new InMemoryConfirmationTokenStore({
      generateToken: () => "22222222-2222-4222-8222-222222222222"
    });
    const created = store.create(input);

    expect(store.consume(created.confirmationToken, "required_response")).toEqual(created.draft);
    expect(() => store.consume(created.confirmationToken, "required_response")).toThrow(
      ConfirmationTokenAlreadyUsedError
    );
  });

  it("rejects an expired token", () => {
    let nowMs = Date.UTC(2026, 6, 10, 8, 0, 0);
    const store = new InMemoryConfirmationTokenStore({
      ttlMs: 1_000,
      now: () => nowMs,
      generateToken: () => "33333333-3333-4333-8333-333333333333"
    });
    const created = store.create(input);
    nowMs += 1_000;

    expect(() => store.consume(created.confirmationToken, "required_response")).toThrow(
      ExpiredConfirmationTokenError
    );
  });

  it("rejects an unknown token", () => {
    const store = new InMemoryConfirmationTokenStore();

    expect(() =>
      store.consume("44444444-4444-4444-8444-444444444444", "required_response")
    ).toThrow(InvalidConfirmationTokenError);
  });

  it("rejects a token created for another action without consuming it", () => {
    const store = new InMemoryConfirmationTokenStore({
      generateToken: () => "55555555-5555-4555-8555-555555555555"
    });
    const created = store.create({ ...input, purpose: "attach_after_response" });

    expect(() => store.consume(created.confirmationToken, "required_response")).toThrow(
      ConfirmationTokenPurposeMismatchError
    );
    expect(store.consume(created.confirmationToken, "attach_after_response")).toEqual(
      created.draft
    );
  });

  it("stores execution mode and isolates the combined response purpose", () => {
    const store = new InMemoryConfirmationTokenStore({
      generateToken: () => "77777777-7777-4777-8777-777777777777"
    });
    const created = store.create({
      ...input,
      purpose: "response_with_cover_letter",
      executionMode: "start_only"
    });

    expect(created.draft).toMatchObject({
      purpose: "response_with_cover_letter",
      executionMode: "start_only"
    });
    expect(() => store.consume(created.confirmationToken, "required_response")).toThrow(
      ConfirmationTokenPurposeMismatchError
    );
    expect(store.consume(created.confirmationToken, "response_with_cover_letter")).toEqual(
      created.draft
    );
  });
});
