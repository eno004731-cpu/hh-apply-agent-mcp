import type { Browser, BrowserContext, CDPSession, Page } from "playwright";
import { describe, expect, it, vi } from "vitest";

import { BrowserSession } from "../src/browser-control/browserSession.js";
import { BrowserPageNotFoundError } from "../src/browser-control/errors.js";
import { PageRegistry } from "../src/browser-control/pageRegistry.js";

type FakePage = {
  page: Page;
  setClosed: (closed: boolean) => void;
};

function createEnvironment(specs: Array<{ targetId: string; url: string; title: string }>) {
  const pages: Page[] = [];
  const targetIds = new Map<Page, string>();
  const context = {
    pages: vi.fn(() => pages),
    newCDPSession: vi.fn(
      async (page: Page) =>
        ({
          send: vi.fn(async () => ({ targetInfo: { targetId: targetIds.get(page) } })),
          detach: vi.fn(async () => undefined)
        }) as unknown as CDPSession
    )
  } as unknown as BrowserContext;

  const createPage = (spec: { targetId: string; url: string; title: string }): FakePage => {
    let closed = false;
    const handlers = new Map<string, Array<(...args: unknown[]) => void>>();
    const page = {
      url: vi.fn(() => spec.url),
      title: vi.fn(async () => spec.title),
      isClosed: vi.fn(() => closed),
      evaluate: vi.fn(async () => true),
      context: vi.fn(() => context),
      mainFrame: vi.fn(() => ({})),
      on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
        handlers.set(event, [...(handlers.get(event) ?? []), handler]);
      })
    } as unknown as Page;
    targetIds.set(page, spec.targetId);
    return { page, setClosed: (value) => (closed = value) };
  };

  const fakePages = specs.map(createPage);
  pages.push(...fakePages.map(({ page }) => page));
  const browser = {
    isConnected: vi.fn(() => true),
    contexts: vi.fn(() => [context])
  } as unknown as Browser;
  const session = new BrowserSession(async () => browser);
  const registry = new PageRegistry(session);

  return { registry, pages, fakePages, createPage };
}

describe("page registry", () => {
  it("uses target IDs and keeps duplicate URLs distinct", async () => {
    const { registry } = createEnvironment([
      { targetId: "target-a", url: "https://example.com", title: "First" },
      { targetId: "target-b", url: "https://example.com", title: "Second" }
    ]);

    await expect(registry.listPages()).resolves.toEqual([
      {
        pageId: "target-a",
        url: "https://example.com",
        title: "First",
        active: true,
        documentVersion: 1
      },
      {
        pageId: "target-b",
        url: "https://example.com",
        title: "Second",
        active: true,
        documentVersion: 1
      }
    ]);
  });

  it("marks a closed page stale", async () => {
    const { registry, pages, fakePages } = createEnvironment([
      { targetId: "target-a", url: "https://example.com", title: "First" }
    ]);
    await registry.listPages();
    fakePages[0]!.setClosed(true);
    pages.splice(0, 1);

    await expect(registry.getPage("target-a")).rejects.toBeInstanceOf(BrowserPageNotFoundError);
  });

  it("rebinds a new Playwright Page object to the same live target ID", async () => {
    const { registry, pages, createPage } = createEnvironment([
      { targetId: "target-a", url: "https://example.com", title: "Before reconnect" }
    ]);
    await registry.listPages();
    const replacement = createPage({
      targetId: "target-a",
      url: "https://example.com/after",
      title: "After reconnect"
    });
    pages.splice(0, 1, replacement.page);

    await expect(registry.listPages()).resolves.toEqual([
      {
        pageId: "target-a",
        url: "https://example.com/after",
        title: "After reconnect",
        active: true,
        documentVersion: 2
      }
    ]);
  });
});
