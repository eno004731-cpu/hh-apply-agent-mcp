import type { Page } from "playwright";

import { classifyElementForSnapshot } from "./riskPolicy.js";
import { fingerprintElement, inspectElement } from "./locatorFactory.js";
import type { PageRegistry } from "./pageRegistry.js";
import type { PageSnapshot } from "./types.js";

const DEFAULT_MAX_TEXT_LENGTH = 20_000;
const MAX_INTERACTIVE_ELEMENTS = 100;
const MAX_HEADINGS = 50;

export class PageSnapshotService {
  constructor(private readonly registry: PageRegistry) {}

  async create(
    pageId: string,
    page: Page,
    maxTextLength = DEFAULT_MAX_TEXT_LENGTH
  ): Promise<PageSnapshot> {
    const safeMaxTextLength = Math.min(Math.max(maxTextLength, 1), DEFAULT_MAX_TEXT_LENGTH);
    const fullText = await page
      .locator("body")
      .innerText({ timeout: 10_000 })
      .catch(() => "");
    const headings = await readHeadings(page);
    const elements = page.locator(
      'a, button, input:not([type="hidden"]), textarea, select, [role], [contenteditable="true"]'
    );
    const count = await elements.count();
    const interactiveElements = [];

    this.registry.clearElementRefs(pageId);

    for (
      let index = 0;
      index < count && interactiveElements.length < MAX_INTERACTIVE_ELEMENTS;
      index += 1
    ) {
      const locator = elements.nth(index);
      if (!(await locator.isVisible().catch(() => false))) continue;

      const inspection = await inspectElement(locator);
      const fingerprint = fingerprintElement(inspection);
      const elementRef = this.registry.registerElement(pageId, locator, fingerprint, inspection);
      interactiveElements.push({
        ...inspection,
        elementRef,
        risk: classifyElementForSnapshot(inspection)
      });
    }

    return {
      pageId,
      url: page.url(),
      title: await page.title().catch(() => ""),
      documentVersion: await this.registry.getDocumentVersion(pageId),
      visibleText: fullText.slice(0, safeMaxTextLength),
      textTruncated: fullText.length > safeMaxTextLength,
      headings,
      interactiveElements
    };
  }
}

async function readHeadings(page: Page): Promise<Array<{ level: number; text: string }>> {
  const headings = page.locator("h1, h2, h3, h4, h5, h6");
  const count = Math.min(await headings.count(), MAX_HEADINGS);
  const result: Array<{ level: number; text: string }> = [];

  for (let index = 0; index < count; index += 1) {
    const heading = headings.nth(index);
    if (!(await heading.isVisible().catch(() => false))) continue;
    const tag = await heading.evaluate((element) => element.tagName);
    const text = (await heading.innerText()).replace(/\s+/g, " ").trim();
    if (text) result.push({ level: Number(tag.slice(1)), text: text.slice(0, 500) });
  }

  return result;
}
