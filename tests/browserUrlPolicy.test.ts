import { describe, expect, it } from "vitest";

import { BrowserUrlBlockedError } from "../src/browser-control/errors.js";
import { BrowserUrlPolicy } from "../src/browser-control/urlPolicy.js";

const publicResolver = async () => ["93.184.216.34"];

describe("browser URL policy", () => {
  it("allows public HTTP(S) URLs", async () => {
    const policy = new BrowserUrlPolicy({ resolveHostname: publicResolver });
    await expect(policy.assertAllowed("https://example.com/path")).resolves.toMatchObject({
      hostname: "example.com"
    });
  });

  it("blocks dangerous schemes and embedded credentials", async () => {
    const policy = new BrowserUrlPolicy({ resolveHostname: publicResolver });
    await expect(policy.assertAllowed("file:///etc/passwd")).rejects.toBeInstanceOf(
      BrowserUrlBlockedError
    );
    await expect(policy.assertAllowed("https://user:pass@example.com")).rejects.toBeInstanceOf(
      BrowserUrlBlockedError
    );
  });

  it("blocks localhost, private networks, and metadata endpoints", async () => {
    const policy = new BrowserUrlPolicy({
      resolveHostname: async (hostname) =>
        hostname === "internal.example" ? ["192.168.1.10"] : ["93.184.216.34"]
    });

    for (const url of [
      "http://127.0.0.1",
      "http://[::1]",
      "http://169.254.169.254/latest/meta-data",
      "https://internal.example"
    ]) {
      await expect(policy.assertAllowed(url)).rejects.toBeInstanceOf(BrowserUrlBlockedError);
    }
  });

  it("supports explicit private-network access for local development", async () => {
    const policy = new BrowserUrlPolicy({ allowPrivateNetwork: true });
    await expect(policy.assertAllowed("http://localhost:3000")).resolves.toMatchObject({
      hostname: "localhost"
    });
  });

  it("enforces allowed and denied domain lists including subdomains", async () => {
    const policy = new BrowserUrlPolicy({
      allowedDomains: ["example.com"],
      deniedDomains: ["blocked.example.com"],
      resolveHostname: publicResolver
    });

    await expect(policy.assertAllowed("https://docs.example.com")).resolves.toBeInstanceOf(URL);
    await expect(policy.assertAllowed("https://other.test")).rejects.toBeInstanceOf(
      BrowserUrlBlockedError
    );
    await expect(policy.assertAllowed("https://blocked.example.com")).rejects.toBeInstanceOf(
      BrowserUrlBlockedError
    );
  });
});
