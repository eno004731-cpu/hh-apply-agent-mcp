import { type Browser, type BrowserContext, type Page } from "playwright";
import { connectBrowser } from "./connectBrowser.js";

export async function createTab(url: string): Promise<Page> {
  const browser = await connectBrowser();
  const contexts: BrowserContext[] = browser.contexts();
  const context = contexts[0];
  if (!context) {
    await contexts[0]?.close();
    throw new Error("No context found");
  }
  const newPage = await context.newPage();
  await newPage.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await newPage.waitForLoadState("networkidle");
  if (newPage.url() != url) {
    await contexts[0]?.close();
    throw new Error("другая страница");
  }
  return newPage;
}
