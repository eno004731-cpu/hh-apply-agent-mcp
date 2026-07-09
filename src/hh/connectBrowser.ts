import { chromium, type Browser } from "playwright";
import { config } from "../config/env.js";
import { ConnectBrowserError } from "./connectBrowserError.js";

export async function connectBrowser(): Promise<Browser> {
  try {
    const browser = await chromium.connectOverCDP(config.CDP_URL);
    return browser;
  } catch (error) {
    throw new ConnectBrowserError(config.CDP_URL, error as Error);
  }
}
