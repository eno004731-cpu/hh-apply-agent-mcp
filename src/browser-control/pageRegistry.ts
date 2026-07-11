import { randomUUID } from "node:crypto";

import type { Locator, Page, Route } from "playwright";

import {
  BrowserPageNotFoundError,
  BrowserTargetIdError,
  StaleElementReferenceError
} from "./errors.js";
import type { ElementInspection, PageInfo } from "./types.js";
import type { BrowserSession } from "./browserSession.js";
import type { BrowserUrlPolicy } from "./urlPolicy.js";

type PageEntry = {
  pageId: string;
  page: Page;
  documentVersion: number;
  lastUrl: string;
  elements: Map<string, ElementEntry>;
};

type ElementEntry = {
  locator: Locator;
  documentVersion: number;
  fingerprint: string;
  inspection: ElementInspection;
};

export class PageRegistry {
  private readonly entries = new Map<string, PageEntry>();
  private readonly installedPages = new WeakSet<Page>();

  constructor(
    private readonly session: BrowserSession,
    private readonly urlPolicy?: BrowserUrlPolicy
  ) {}

  async listPages(): Promise<PageInfo[]> {
    await this.reconcile();
    const pages: PageInfo[] = [];

    for (const entry of this.entries.values()) {
      if (entry.page.isClosed()) continue;

      pages.push({
        pageId: entry.pageId,
        url: entry.page.url(),
        title: await entry.page.title().catch(() => ""),
        active: await entry.page
          .evaluate(() => document.visibilityState === "visible")
          .catch(() => false),
        documentVersion: entry.documentVersion
      });
    }

    return pages;
  }

  async registerPage(page: Page): Promise<PageInfo> {
    const pageId = await getTargetId(page);
    const existing = this.entries.get(pageId);

    if (existing && existing.page !== page) {
      existing.page = page;
      existing.documentVersion += 1;
      existing.lastUrl = page.url();
      existing.elements.clear();
      await this.installLifecycleHooks(existing);
    } else if (!existing) {
      const entry: PageEntry = {
        pageId,
        page,
        documentVersion: 1,
        lastUrl: page.url(),
        elements: new Map()
      };
      this.entries.set(pageId, entry);
      await this.installLifecycleHooks(entry);
    }

    const entry = this.entries.get(pageId)!;
    return {
      pageId,
      url: page.url(),
      title: await page.title().catch(() => ""),
      active: await page.evaluate(() => document.visibilityState === "visible").catch(() => false),
      documentVersion: entry.documentVersion
    };
  }

  async getPage(pageId: string): Promise<Page> {
    await this.reconcile();
    const entry = this.entries.get(pageId);

    if (!entry || entry.page.isClosed()) {
      this.entries.delete(pageId);
      throw new BrowserPageNotFoundError(pageId);
    }

    return entry.page;
  }

  async getDocumentVersion(pageId: string): Promise<number> {
    await this.getPage(pageId);
    return this.entries.get(pageId)!.documentVersion;
  }

  clearElementRefs(pageId: string): void {
    this.entries.get(pageId)?.elements.clear();
  }

  registerElement(
    pageId: string,
    locator: Locator,
    fingerprint: string,
    inspection: ElementInspection
  ): string {
    const entry = this.entries.get(pageId);

    if (!entry) {
      throw new BrowserPageNotFoundError(pageId);
    }

    const elementRef = `el_${randomUUID()}`;
    entry.elements.set(elementRef, {
      locator,
      documentVersion: entry.documentVersion,
      fingerprint,
      inspection
    });
    return elementRef;
  }

  async resolveElementRef(
    pageId: string,
    elementRef: string,
    requireVisible = true
  ): Promise<{ locator: Locator; fingerprint: string; inspection: ElementInspection }> {
    await this.getPage(pageId);
    const entry = this.entries.get(pageId)!;
    const element = entry.elements.get(elementRef);

    if (
      !element ||
      element.documentVersion !== entry.documentVersion ||
      (requireVisible && !(await element.locator.isVisible().catch(() => false)))
    ) {
      throw new StaleElementReferenceError(pageId, elementRef);
    }

    return element;
  }

  private async reconcile(): Promise<void> {
    const browser = await this.session.getBrowser();
    const liveIds = new Set<string>();

    for (const context of browser.contexts()) {
      for (const page of context.pages()) {
        if (page.isClosed()) continue;
        const info = await this.registerPage(page);
        liveIds.add(info.pageId);
      }
    }

    for (const pageId of this.entries.keys()) {
      if (!liveIds.has(pageId)) this.entries.delete(pageId);
    }
  }

  private async installLifecycleHooks(entry: PageEntry): Promise<void> {
    if (this.installedPages.has(entry.page)) return;
    this.installedPages.add(entry.page);

    entry.page.on("framenavigated", (frame) => {
      if (frame !== entry.page.mainFrame()) return;
      entry.documentVersion += 1;
      entry.lastUrl = frame.url();
      entry.elements.clear();
    });
    entry.page.on("close", () => this.entries.delete(entry.pageId));

    if (this.urlPolicy) {
      await entry.page.route("**/*", async (route) => this.guardNavigation(entry.page, route));
    }
  }

  private async guardNavigation(page: Page, route: Route): Promise<void> {
    const request = route.request();

    if (!request.isNavigationRequest() || request.frame() !== page.mainFrame()) {
      await route.continue();
      return;
    }

    try {
      await this.urlPolicy!.assertAllowed(request.url());
      await route.continue();
    } catch {
      await route.abort("blockedbyclient");
    }
  }
}

async function getTargetId(page: Page): Promise<string> {
  const context = page.context();
  const session = await context.newCDPSession(page);

  try {
    const result = (await session.send("Target.getTargetInfo")) as {
      targetInfo?: { targetId?: string };
    };
    const targetId = result.targetInfo?.targetId;

    if (!targetId) throw new Error("Target.getTargetInfo returned no targetId.");
    return targetId;
  } catch (error) {
    throw new BrowserTargetIdError(page.url(), error);
  } finally {
    await session.detach().catch(() => undefined);
  }
}
