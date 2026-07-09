import { describe, expect, it } from "vitest";

import { assertTransition, canTransition } from "../src/application/responseState.js";

describe("response state machine", () => {
  it("allows the happy path", () => {
    expect(canTransition("NEW", "SESSION_CHECKED")).toBe(true);
    expect(canTransition("SESSION_CHECKED", "VACANCY_PARSED")).toBe(true);
    expect(canTransition("VACANCY_PARSED", "DRAFT_READY")).toBe(true);
    expect(canTransition("DRAFT_READY", "USER_APPROVED")).toBe(true);
  });

  it("blocks submit-like transitions before approval", () => {
    expect(canTransition("DRAFT_READY", "RESPONSE_STARTED")).toBe(false);
    expect(() => assertTransition("DRAFT_READY", "RESPONSE_STARTED")).toThrow(
      "Invalid response state transition"
    );
  });
});
