import { describe, expect, it } from "vitest";

import { classifyBrowserAction } from "../src/browser-control/riskPolicy.js";
import type { BrowserAction, ElementInspection } from "../src/browser-control/types.js";

const link: ElementInspection = {
  tag: "a",
  role: "link",
  name: "Documentation",
  type: null,
  dataQa: null,
  formAction: null,
  formText: null,
  disabled: false,
  password: false
};

function click(inspection: ElementInspection, requestedRisk?: BrowserAction["requestedRisk"]) {
  return classifyBrowserAction(
    {
      type: "click",
      pageId: "page-1",
      target: { by: "text", value: inspection.name ?? "element" },
      ...(requestedRisk === undefined ? {} : { requestedRisk })
    },
    inspection,
    false
  );
}

describe("browser risk policy", () => {
  it("classifies a normal link as low risk", () => {
    expect(click(link)).toBe("low");
    expect(click({ ...link, name: "browser-control-mcp" })).toBe("low");
    expect(click({ ...link, name: "payment-service" })).toBe("low");
  });

  it("classifies unknown buttons conservatively", () => {
    expect(click({ ...link, tag: "button", role: "button", name: "Continue" })).toBe("sensitive");
  });

  it("classifies submit and destructive actions as irreversible", () => {
    expect(click({ ...link, tag: "button", role: "button", type: "submit", name: "Save" })).toBe(
      "irreversible"
    );
    expect(click({ ...link, tag: "button", role: "button", name: "Удалить аккаунт" })).toBe(
      "irreversible"
    );
  });

  it("classifies payment, purchase, and transfer actions as critical", () => {
    for (const name of ["Оплатить", "Купить", "Transfer money", "Checkout"]) {
      expect(click({ ...link, tag: "button", role: "button", name })).toBe("critical");
    }
  });

  it("blocks an unnamed submit control inside a payment form", () => {
    expect(
      click({
        ...link,
        tag: "button",
        role: "button",
        name: null,
        type: "submit",
        formAction: "https://shop.example/checkout",
        formText: "Order total: 100 USD"
      })
    ).toBe("critical");
  });

  it("never allows requested risk to lower inferred risk", () => {
    const payment = { ...link, tag: "button", role: "button", name: "Оплатить" };
    expect(click(payment, "low")).toBe("critical");
    expect(click(link, "irreversible")).toBe("irreversible");
  });

  it("requires confirmation for password and OTP fields", () => {
    expect(
      classifyBrowserAction(
        {
          type: "fill",
          pageId: "page-1",
          target: { by: "label", value: "Password" },
          value: "secret"
        },
        { ...link, tag: "input", role: null, name: "Password", type: "password", password: true },
        false
      )
    ).toBe("sensitive");
  });

  it("requires confirmation before closing a page modified by the agent", () => {
    expect(classifyBrowserAction({ type: "close", pageId: "page-1" }, null, true)).toBe(
      "sensitive"
    );
    expect(classifyBrowserAction({ type: "close", pageId: "page-1" }, null, false)).toBe("low");
  });
});
