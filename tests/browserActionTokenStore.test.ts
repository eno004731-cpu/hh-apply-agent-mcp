import { describe, expect, it } from "vitest";

import { BrowserActionTokenStore } from "../src/browser-control/actionTokenStore.js";
import {
  BrowserActionTokenAlreadyUsedError,
  ExpiredBrowserActionTokenError,
  InvalidBrowserActionTokenError
} from "../src/browser-control/errors.js";
import type { PreparedBrowserAction } from "../src/browser-control/types.js";

const prepared: PreparedBrowserAction = {
  action: {
    type: "click",
    pageId: "target-1",
    target: { by: "ref", value: "el-1" }
  },
  risk: "irreversible",
  summary: "Click Send on https://example.com",
  pageId: "target-1",
  pageUrl: "https://example.com/form",
  pageOrigin: "https://example.com",
  documentVersion: 3,
  elementFingerprint: "abc123"
};

describe("browser action token store", () => {
  it("stores the exact action and consumes it once", () => {
    const store = new BrowserActionTokenStore({
      now: () => Date.UTC(2026, 6, 11, 10, 0, 0),
      generateToken: () => "99999999-9999-4999-8999-999999999999"
    });
    const created = store.create(prepared);

    expect(created).toEqual({
      confirmationToken: "99999999-9999-4999-8999-999999999999",
      expiresAt: "2026-07-11T10:02:00.000Z"
    });
    expect(store.consume(created.confirmationToken)).toEqual(prepared);
    expect(() => store.consume(created.confirmationToken)).toThrow(
      BrowserActionTokenAlreadyUsedError
    );
  });

  it("rejects expired and unknown tokens", () => {
    let now = 1_000;
    const store = new BrowserActionTokenStore({
      ttlMs: 100,
      now: () => now,
      generateToken: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
    });
    const created = store.create(prepared);
    now += 100;

    expect(() => store.consume(created.confirmationToken)).toThrow(ExpiredBrowserActionTokenError);
    expect(() => store.consume("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")).toThrow(
      InvalidBrowserActionTokenError
    );
  });
});
