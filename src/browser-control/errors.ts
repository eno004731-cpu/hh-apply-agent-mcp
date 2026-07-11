export class BrowserControlError extends Error {
  constructor(
    name: string,
    message: string,
    readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = name;
  }
}

export class BrowserPageNotFoundError extends BrowserControlError {
  constructor(pageId: string) {
    super("BrowserPageNotFoundError", "The browser page is closed or unavailable.", { pageId });
  }
}

export class BrowserContextNotFoundError extends BrowserControlError {
  constructor() {
    super("BrowserContextNotFoundError", "Chrome has no browser context available through CDP.");
  }
}

export class BrowserTargetIdError extends BrowserControlError {
  constructor(url: string, cause?: unknown) {
    super("BrowserTargetIdError", "Could not determine the Chrome target ID for a page.", {
      url: sanitizeUrl(url)
    });
    this.cause = cause;
  }
}

export class BrowserElementNotFoundError extends BrowserControlError {
  constructor(pageId: string) {
    super("BrowserElementNotFoundError", "The requested element was not found or is not visible.", {
      pageId
    });
  }
}

export class BrowserElementAmbiguousError extends BrowserControlError {
  constructor(pageId: string, count: number) {
    super("BrowserElementAmbiguousError", "The element target matches multiple visible elements.", {
      pageId,
      count
    });
  }
}

export class StaleElementReferenceError extends BrowserControlError {
  constructor(pageId: string, elementRef: string) {
    super("StaleElementReferenceError", "The element reference is stale or unknown.", {
      pageId,
      elementRef
    });
  }
}

export class BrowserUrlBlockedError extends BrowserControlError {
  constructor(url: string, reason: string) {
    super("BrowserUrlBlockedError", "The browser URL is blocked by the security policy.", {
      url: sanitizeUrl(url),
      reason
    });
  }
}

function sanitizeUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return "[invalid URL]";
  }
}

export class PaymentActionBlockedError extends BrowserControlError {
  constructor(pageId: string, summary: string) {
    super(
      "PaymentActionBlockedError",
      "Payment, purchase, and money-transfer actions are blocked in the MVP.",
      { pageId, summary }
    );
  }
}

export class InvalidBrowserActionTokenError extends BrowserControlError {
  constructor() {
    super("InvalidBrowserActionTokenError", "The browser action confirmation token is invalid.");
  }
}

export class ExpiredBrowserActionTokenError extends BrowserControlError {
  constructor(expiresAt: string) {
    super("ExpiredBrowserActionTokenError", "The browser action confirmation token has expired.", {
      expiresAt
    });
  }
}

export class BrowserActionTokenAlreadyUsedError extends BrowserControlError {
  constructor() {
    super(
      "BrowserActionTokenAlreadyUsedError",
      "The browser action confirmation token has already been used."
    );
  }
}

export class BrowserActionChangedError extends BrowserControlError {
  constructor(pageId: string) {
    super(
      "BrowserActionChangedError",
      "The page or target changed after confirmation; the action was not executed.",
      { pageId }
    );
  }
}

export class BrowserActionOutcomeUnknownError extends BrowserControlError {
  constructor(pageId: string, action: string, cause?: unknown) {
    super(
      "BrowserActionOutcomeUnknownError",
      "The browser action may have executed, but its outcome is unknown. It will not be retried.",
      { pageId, action }
    );
    this.cause = cause;
  }
}

export class BrowserElementDisabledError extends BrowserControlError {
  constructor(pageId: string) {
    super("BrowserElementDisabledError", "The requested element is disabled.", { pageId });
  }
}

export class BrowserScreenshotTooLargeError extends BrowserControlError {
  constructor(sizeBytes: number, maxBytes: number) {
    super("BrowserScreenshotTooLargeError", "The browser screenshot exceeds the size limit.", {
      sizeBytes,
      maxBytes
    });
  }
}
