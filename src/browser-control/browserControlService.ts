import type { Page } from "playwright";

import { BrowserActionTokenStore } from "./actionTokenStore.js";
import type { BrowserSession } from "./browserSession.js";
import {
  BrowserActionChangedError,
  BrowserActionOutcomeUnknownError,
  BrowserControlError,
  BrowserElementDisabledError,
  BrowserScreenshotTooLargeError,
  PaymentActionBlockedError
} from "./errors.js";
import { LocatorFactory } from "./locatorFactory.js";
import type { PageRegistry } from "./pageRegistry.js";
import type { PageSnapshotService } from "./pageSnapshotService.js";
import { classifyBrowserAction, createActionSummary, isRiskGreater } from "./riskPolicy.js";
import type {
  BrowserAction,
  BrowserActionResult,
  BrowserWaitCondition,
  ElementInspection,
  PageInfo,
  PageSnapshot,
  PreparedBrowserAction
} from "./types.js";
import type { BrowserUrlPolicy } from "./urlPolicy.js";

const MAX_TIMEOUT_MS = 30_000;
const MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024;

export class BrowserControlService {
  private readonly dirtyPages = new Set<string>();

  constructor(
    private readonly session: BrowserSession,
    private readonly registry: PageRegistry,
    private readonly locatorFactory: LocatorFactory,
    private readonly snapshotService: PageSnapshotService,
    private readonly urlPolicy: BrowserUrlPolicy,
    private readonly actionTokens: BrowserActionTokenStore
  ) {}

  listPages(): Promise<PageInfo[]> {
    return this.registry.listPages();
  }

  async openPage(
    url: string,
    waitUntil: "domcontentloaded" | "load" = "domcontentloaded"
  ): Promise<PageInfo> {
    await this.urlPolicy.assertAllowed(url);
    const context = await this.session.getContext();
    const page = await context.newPage();

    try {
      await this.registry.registerPage(page);
      await page.goto(url, { waitUntil, timeout: MAX_TIMEOUT_MS });
      await this.urlPolicy.assertAllowed(page.url());
      return this.registry.registerPage(page);
    } catch (error) {
      await page.close().catch(() => undefined);
      throw error;
    }
  }

  async getPageSnapshot(pageId: string, maxTextLength?: number): Promise<PageSnapshot> {
    const page = await this.getAllowedPage(pageId);
    return this.snapshotService.create(pageId, page, maxTextLength);
  }

  async click(
    pageId: string,
    target: Extract<BrowserAction, { type: "click" }>["target"],
    requestedRisk?: BrowserAction["requestedRisk"]
  ): Promise<BrowserActionResult> {
    return this.prepareOrExecute({
      type: "click",
      pageId,
      target,
      ...(requestedRisk === undefined ? {} : { requestedRisk })
    });
  }

  async fill(
    pageId: string,
    target: Extract<BrowserAction, { type: "fill" }>["target"],
    value: string,
    requestedRisk?: BrowserAction["requestedRisk"]
  ): Promise<BrowserActionResult> {
    return this.prepareOrExecute({
      type: "fill",
      pageId,
      target,
      value,
      ...(requestedRisk === undefined ? {} : { requestedRisk })
    });
  }

  async type(
    pageId: string,
    target: Extract<BrowserAction, { type: "type" }>["target"],
    text: string,
    delayMs = 0,
    requestedRisk?: BrowserAction["requestedRisk"]
  ): Promise<BrowserActionResult> {
    return this.prepareOrExecute({
      type: "type",
      pageId,
      target,
      text,
      delayMs,
      ...(requestedRisk === undefined ? {} : { requestedRisk })
    });
  }

  async closePage(
    pageId: string,
    requestedRisk?: BrowserAction["requestedRisk"]
  ): Promise<BrowserActionResult> {
    return this.prepareOrExecute({
      type: "close",
      pageId,
      ...(requestedRisk === undefined ? {} : { requestedRisk })
    });
  }

  async executeConfirmedAction(confirmationToken: string): Promise<BrowserActionResult> {
    const prepared = this.actionTokens.consume(confirmationToken);
    const page = await this.getAllowedPage(prepared.pageId);
    const currentVersion = await this.registry.getDocumentVersion(prepared.pageId);

    if (
      page.url() !== prepared.pageUrl ||
      new URL(page.url()).origin !== prepared.pageOrigin ||
      currentVersion !== prepared.documentVersion
    ) {
      throw new BrowserActionChangedError(prepared.pageId);
    }

    const resolved = await this.resolveActionTarget(prepared.action, page);

    if (resolved && resolved.fingerprint !== prepared.elementFingerprint) {
      throw new BrowserActionChangedError(prepared.pageId);
    }

    const currentRisk = classifyBrowserAction(
      prepared.action,
      resolved?.inspection ?? null,
      this.dirtyPages.has(prepared.pageId)
    );

    if (currentRisk === "critical") {
      throw new PaymentActionBlockedError(prepared.pageId, prepared.summary);
    }

    if (isRiskGreater(currentRisk, prepared.risk)) {
      throw new BrowserActionChangedError(prepared.pageId);
    }

    return this.execute(prepared.action, page, resolved?.locator ?? null, currentRisk);
  }

  async waitFor(
    pageId: string,
    condition: BrowserWaitCondition,
    timeoutMs = 10_000
  ): Promise<void> {
    const page = await this.getAllowedPage(pageId);
    const timeout = normalizeTimeout(timeoutMs);

    switch (condition.type) {
      case "element": {
        const locator = await this.locatorFactory.locateForWait(pageId, page, condition.target);

        if (condition.state === "visible") {
          await locator.first().waitFor({ state: "visible", timeout });
          await this.locatorFactory.resolve(pageId, page, condition.target);
        } else {
          await waitUntilAllHidden(page, locator, timeout);
        }
        return;
      }
      case "text": {
        const locator = page.getByText(condition.value);
        if (condition.state === "visible") {
          await locator.first().waitFor({ state: "visible", timeout });
        } else {
          await waitUntilAllHidden(page, locator, timeout);
        }
        return;
      }
      case "url":
        await page.waitForURL(
          condition.match === "exact"
            ? condition.value
            : (url) => url.toString().includes(condition.value),
          { timeout }
        );
    }
  }

  async screenshot(
    pageId: string,
    fullPage = false
  ): Promise<{ data: string; mimeType: "image/png"; pageId: string; url: string }> {
    const page = await this.getAllowedPage(pageId);
    const buffer = await page.screenshot({ type: "png", fullPage, timeout: MAX_TIMEOUT_MS });

    if (buffer.byteLength > MAX_SCREENSHOT_BYTES) {
      throw new BrowserScreenshotTooLargeError(buffer.byteLength, MAX_SCREENSHOT_BYTES);
    }

    return { data: buffer.toString("base64"), mimeType: "image/png", pageId, url: page.url() };
  }

  private async prepareOrExecute(action: BrowserAction): Promise<BrowserActionResult> {
    const page = await this.getAllowedPage(action.pageId);
    const resolved = await this.resolveActionTarget(action, page);
    const risk = classifyBrowserAction(
      action,
      resolved?.inspection ?? null,
      this.dirtyPages.has(action.pageId)
    );
    const summary = createActionSummary(
      action,
      resolved?.inspection ?? null,
      new URL(page.url()).origin
    );

    if (risk === "critical") {
      throw new PaymentActionBlockedError(action.pageId, summary);
    }

    if (risk === "sensitive" || risk === "irreversible") {
      const prepared: PreparedBrowserAction = Object.freeze({
        action,
        risk,
        summary,
        pageId: action.pageId,
        pageUrl: page.url(),
        pageOrigin: new URL(page.url()).origin,
        documentVersion: await this.registry.getDocumentVersion(action.pageId),
        elementFingerprint: resolved?.fingerprint ?? null
      });
      const token = this.actionTokens.create(prepared);

      return {
        status: "confirmation_required",
        action: action.type,
        pageId: action.pageId,
        risk,
        summary,
        ...token
      };
    }

    return this.execute(action, page, resolved?.locator ?? null, risk);
  }

  private async execute(
    action: BrowserAction,
    page: Page,
    locator: Awaited<ReturnType<LocatorFactory["resolve"]>>["locator"] | null,
    risk: BrowserActionResult["risk"]
  ): Promise<BrowserActionResult> {
    try {
      switch (action.type) {
        case "click":
          await locator!.click({ timeout: 10_000 });
          break;
        case "fill":
          await locator!.fill(action.value, { timeout: 10_000 });
          if ((await locator!.inputValue()) !== action.value) {
            throw new BrowserControlError(
              "BrowserFillValueMismatchError",
              "The field value does not match the requested value.",
              { pageId: action.pageId }
            );
          }
          this.dirtyPages.add(action.pageId);
          break;
        case "type":
          await locator!.pressSequentially(action.text, {
            delay: action.delayMs,
            timeout: 10_000
          });
          this.dirtyPages.add(action.pageId);
          break;
        case "close":
          await page.close({ runBeforeUnload: false });
          this.dirtyPages.delete(action.pageId);
          break;
      }
    } catch (error) {
      if (action.type === "click" || action.type === "close") {
        throw new BrowserActionOutcomeUnknownError(action.pageId, action.type, error);
      }

      throw error;
    }

    return {
      status: "executed",
      action: action.type,
      pageId: action.pageId,
      risk,
      url: page.isClosed() ? null : page.url()
    };
  }

  private async resolveActionTarget(action: BrowserAction, page: Page) {
    if (action.type === "close") return null;
    const resolved = await this.locatorFactory.resolve(action.pageId, page, action.target);
    if (resolved.inspection.disabled) throw new BrowserElementDisabledError(action.pageId);
    return resolved;
  }

  private async getAllowedPage(pageId: string): Promise<Page> {
    const page = await this.registry.getPage(pageId);
    await this.urlPolicy.assertAllowed(page.url());
    return page;
  }
}

function normalizeTimeout(timeoutMs: number): number {
  if (!Number.isFinite(timeoutMs) || timeoutMs < 0) return 10_000;
  return Math.min(Math.floor(timeoutMs), MAX_TIMEOUT_MS);
}

async function waitUntilAllHidden(
  page: Page,
  locator: Awaited<ReturnType<LocatorFactory["locateForWait"]>>,
  timeoutMs: number
): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  do {
    const count = await locator.count();
    let anyVisible = false;

    for (let index = 0; index < count; index += 1) {
      if (
        await locator
          .nth(index)
          .isVisible()
          .catch(() => false)
      ) {
        anyVisible = true;
        break;
      }
    }

    if (!anyVisible) return;
    if (Date.now() >= deadline) {
      throw new BrowserControlError(
        "BrowserWaitTimeoutError",
        "Browser wait condition timed out.",
        {
          timeoutMs
        }
      );
    }

    await page.waitForTimeout(100);
  } while (true);
}
