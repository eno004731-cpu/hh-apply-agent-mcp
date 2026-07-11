import { config } from "../config/env.js";
import { BrowserActionTokenStore } from "./actionTokenStore.js";
import { BrowserControlService } from "./browserControlService.js";
import { BrowserSession } from "./browserSession.js";
import { LocatorFactory } from "./locatorFactory.js";
import { PageRegistry } from "./pageRegistry.js";
import { PageSnapshotService } from "./pageSnapshotService.js";
import { BrowserUrlPolicy } from "./urlPolicy.js";

export function createBrowserControlService(): BrowserControlService {
  const session = new BrowserSession();
  const urlPolicy = new BrowserUrlPolicy({
    allowedDomains: config.BROWSER_ALLOWED_DOMAINS,
    deniedDomains: config.BROWSER_DENIED_DOMAINS,
    allowPrivateNetwork: config.BROWSER_ALLOW_PRIVATE_NETWORK
  });
  const registry = new PageRegistry(session, urlPolicy);
  const locatorFactory = new LocatorFactory(registry);
  const snapshotService = new PageSnapshotService(registry);
  return new BrowserControlService(
    session,
    registry,
    locatorFactory,
    snapshotService,
    urlPolicy,
    new BrowserActionTokenStore()
  );
}
