import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

import { BrowserUrlBlockedError } from "./errors.js";

export type BrowserUrlPolicyOptions = {
  allowedDomains?: string[];
  deniedDomains?: string[];
  allowPrivateNetwork?: boolean;
  resolveHostname?: (hostname: string) => Promise<string[]>;
};

const METADATA_HOSTS = new Set(["169.254.169.254", "metadata.google.internal"]);

export class BrowserUrlPolicy {
  private readonly allowedDomains: string[];
  private readonly deniedDomains: string[];
  private readonly allowPrivateNetwork: boolean;
  private readonly resolveHostname: (hostname: string) => Promise<string[]>;

  constructor(options: BrowserUrlPolicyOptions = {}) {
    this.allowedDomains = normalizeDomains(options.allowedDomains ?? []);
    this.deniedDomains = normalizeDomains(options.deniedDomains ?? []);
    this.allowPrivateNetwork = options.allowPrivateNetwork ?? false;
    this.resolveHostname = options.resolveHostname ?? resolveAllAddresses;
  }

  async assertAllowed(rawUrl: string): Promise<URL> {
    let url: URL;

    try {
      url = new URL(rawUrl);
    } catch {
      throw new BrowserUrlBlockedError(rawUrl, "invalid_url");
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new BrowserUrlBlockedError(rawUrl, "scheme_not_allowed");
    }

    if (url.username || url.password) {
      throw new BrowserUrlBlockedError(rawUrl, "embedded_credentials_not_allowed");
    }

    const hostname = url.hostname
      .toLowerCase()
      .replace(/\.$/, "")
      .replace(/^\[|\]$/g, "");

    if (!hostname) {
      throw new BrowserUrlBlockedError(rawUrl, "hostname_missing");
    }

    if (METADATA_HOSTS.has(hostname)) {
      throw new BrowserUrlBlockedError(rawUrl, "metadata_endpoint_blocked");
    }

    if (matchesAnyDomain(hostname, this.deniedDomains)) {
      throw new BrowserUrlBlockedError(rawUrl, "domain_denied");
    }

    if (this.allowedDomains.length > 0 && !matchesAnyDomain(hostname, this.allowedDomains)) {
      throw new BrowserUrlBlockedError(rawUrl, "domain_not_allowlisted");
    }

    if (!this.allowPrivateNetwork) {
      const addresses = isIP(hostname) ? [hostname] : await this.resolveHostname(hostname);

      if (hostname === "localhost" || addresses.some(isPrivateAddress)) {
        throw new BrowserUrlBlockedError(rawUrl, "private_network_blocked");
      }
    }

    return url;
  }
}

function normalizeDomains(domains: string[]): string[] {
  return domains.map((domain) => domain.trim().toLowerCase()).filter(Boolean);
}

function matchesAnyDomain(hostname: string, domains: string[]): boolean {
  return domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

async function resolveAllAddresses(hostname: string): Promise<string[]> {
  try {
    const records = await lookup(hostname, { all: true, verbatim: true });
    return records.map((record) => record.address);
  } catch {
    throw new BrowserUrlBlockedError(`https://${hostname}`, "hostname_resolution_failed");
  }
}

function isPrivateAddress(address: string): boolean {
  const normalized = address.toLowerCase();

  if (normalized === "::1" || normalized === "0:0:0:0:0:0:0:1") {
    return true;
  }

  if (
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80:")
  ) {
    return true;
  }

  const ipv4 = normalized.startsWith("::ffff:") ? normalized.slice(7) : normalized;
  const parts = ipv4.split(".").map(Number);

  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) {
    return false;
  }

  const [first = -1, second = -1] = parts;
  return (
    first === 10 ||
    first === 127 ||
    first === 0 ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}
