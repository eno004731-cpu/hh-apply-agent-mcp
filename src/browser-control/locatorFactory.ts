import { createHash } from "node:crypto";

import type { Locator, Page } from "playwright";

import { BrowserElementAmbiguousError, BrowserElementNotFoundError } from "./errors.js";
import type { PageRegistry } from "./pageRegistry.js";
import type { ElementInspection, ElementTarget } from "./types.js";

export class LocatorFactory {
  constructor(private readonly registry: PageRegistry) {}

  async resolve(
    pageId: string,
    page: Page,
    target: ElementTarget
  ): Promise<{ locator: Locator; inspection: ElementInspection; fingerprint: string }> {
    if (target.by === "ref") {
      const resolved = await this.registry.resolveElementRef(pageId, target.value);
      const inspection = await inspectElement(resolved.locator);
      return { locator: resolved.locator, inspection, fingerprint: fingerprintElement(inspection) };
    }

    const locator = createLocator(page, target);
    const visible: Locator[] = [];
    const count = await locator.count();

    for (let index = 0; index < count; index += 1) {
      const candidate = locator.nth(index);
      if (await candidate.isVisible().catch(() => false)) visible.push(candidate);
    }

    if (visible.length === 0) throw new BrowserElementNotFoundError(pageId);
    if (visible.length > 1) throw new BrowserElementAmbiguousError(pageId, visible.length);

    const resolved = visible[0]!;
    const inspection = await inspectElement(resolved);
    return { locator: resolved, inspection, fingerprint: fingerprintElement(inspection) };
  }

  async locateForWait(pageId: string, page: Page, target: ElementTarget): Promise<Locator> {
    if (target.by === "ref") {
      return (await this.registry.resolveElementRef(pageId, target.value, false)).locator;
    }

    return createLocator(page, target);
  }
}

export async function inspectElement(locator: Locator): Promise<ElementInspection> {
  return locator.evaluate((element) => {
    const actionable =
      element.closest('button, a, input, summary, [role="button"], [role="link"], [onclick]') ??
      element;
    const html = actionable as HTMLElement;
    const input = actionable instanceof HTMLInputElement ? actionable : null;
    const control = actionable as HTMLButtonElement | HTMLInputElement | HTMLSelectElement;
    const labels = "labels" in control && control.labels ? Array.from(control.labels) : [];
    const labelText = labels
      .map((label) => label.textContent?.trim())
      .filter(Boolean)
      .join(" ");
    const rawName =
      actionable.getAttribute("aria-label") ||
      labelText ||
      actionable.getAttribute("title") ||
      actionable.getAttribute("placeholder") ||
      (input && ["button", "submit", "reset"].includes(input.type) ? input.value : null) ||
      html.innerText?.trim() ||
      null;
    const form = "form" in control ? control.form : null;

    return {
      tag: actionable.tagName.toLowerCase(),
      role: actionable.getAttribute("role"),
      name: rawName?.replace(/\s+/g, " ").slice(0, 240) ?? null,
      type:
        actionable instanceof HTMLInputElement
          ? actionable.type
          : actionable instanceof HTMLButtonElement
            ? actionable.form
              ? actionable.type
              : (actionable.getAttribute("type") ?? "button")
            : actionable.getAttribute("type"),
      dataQa:
        actionable.getAttribute("data-qa") ||
        actionable.getAttribute("data-testid") ||
        actionable.getAttribute("data-test-id"),
      formAction: form?.action || null,
      formText: form?.innerText.replace(/\s+/g, " ").trim().slice(0, 500) || null,
      disabled: "disabled" in control ? Boolean(control.disabled) : false,
      password: input?.type === "password"
    };
  });
}

export function fingerprintElement(inspection: ElementInspection): string {
  return createHash("sha256").update(JSON.stringify(inspection)).digest("hex");
}

function createLocator(page: Page, target: Exclude<ElementTarget, { by: "ref" }>): Locator {
  switch (target.by) {
    case "testId": {
      const value = escapeAttributeValue(target.value);
      return page.locator(
        `[data-testid="${value}"], [data-test-id="${value}"], [data-qa="${value}"]`
      );
    }
    case "role":
      return page.getByRole(target.role as Parameters<Page["getByRole"]>[0], {
        ...(target.name === undefined ? {} : { name: target.name }),
        ...(target.exact === undefined ? {} : { exact: target.exact })
      });
    case "label":
      return page.getByLabel(target.value, { exact: target.exact ?? false });
    case "placeholder":
      return page.getByPlaceholder(target.value, { exact: target.exact ?? false });
    case "text":
      return page.getByText(target.value, { exact: target.exact ?? false });
    case "css":
      return page.locator(target.value);
  }
}

function escapeAttributeValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}
