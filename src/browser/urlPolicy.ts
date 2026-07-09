import { config } from "../config/env.js";

export function assertAllowedUrl(rawUrl: string): URL {
  const url = new URL(rawUrl);
  const hostname = url.hostname.toLowerCase();

  const isAllowed = config.ALLOWED_DOMAINS.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
  );

  if (!isAllowed) {
    throw new Error(`Domain is not allowlisted: ${hostname}`);
  }

  return url;
}
