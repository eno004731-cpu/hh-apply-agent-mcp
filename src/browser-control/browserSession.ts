import type { Browser, BrowserContext } from "playwright";

import { connectBrowser } from "../hh/connectBrowser.js";
import { BrowserContextNotFoundError } from "./errors.js";

export type ConnectBrowser = () => Promise<Browser>;

export class BrowserSession {
  private browser: Browser | null = null;

  constructor(private readonly connect: ConnectBrowser = connectBrowser) {}

  async getBrowser(): Promise<Browser> {
    if (!this.browser?.isConnected()) {
      this.browser = await this.connect();
    }

    return this.browser;
  }

  async getContext(): Promise<BrowserContext> {
    const browser = await this.getBrowser();
    const context = browser.contexts()[0];

    if (!context) {
      throw new BrowserContextNotFoundError();
    }

    return context;
  }
}
