export const browserRisks = ["read", "low", "sensitive", "irreversible", "critical"] as const;

export type BrowserRisk = (typeof browserRisks)[number];

export const browserActionTypes = ["click", "fill", "type", "close"] as const;

export type BrowserActionType = (typeof browserActionTypes)[number];

export type ElementTarget =
  | { by: "ref"; value: string }
  | { by: "testId"; value: string }
  | { by: "role"; role: string; name?: string | undefined; exact?: boolean | undefined }
  | { by: "label"; value: string; exact?: boolean | undefined }
  | { by: "placeholder"; value: string; exact?: boolean | undefined }
  | { by: "text"; value: string; exact?: boolean | undefined }
  | { by: "css"; value: string };

export type PageInfo = {
  pageId: string;
  url: string;
  title: string;
  active: boolean;
  documentVersion: number;
};

export type ElementInspection = {
  tag: string;
  role: string | null;
  name: string | null;
  type: string | null;
  dataQa: string | null;
  formAction: string | null;
  formText: string | null;
  disabled: boolean;
  password: boolean;
};

export type PageElement = ElementInspection & {
  elementRef: string;
  risk: BrowserRisk;
};

export type PageSnapshot = {
  pageId: string;
  url: string;
  title: string;
  documentVersion: number;
  visibleText: string;
  textTruncated: boolean;
  headings: Array<{ level: number; text: string }>;
  interactiveElements: PageElement[];
};

type BaseBrowserAction = {
  pageId: string;
  requestedRisk?: BrowserRisk | undefined;
};

export type BrowserAction =
  | (BaseBrowserAction & { type: "click"; target: ElementTarget })
  | (BaseBrowserAction & { type: "fill"; target: ElementTarget; value: string })
  | (BaseBrowserAction & {
      type: "type";
      target: ElementTarget;
      text: string;
      delayMs: number;
    })
  | (BaseBrowserAction & { type: "close" });

export type ExecutedActionResult = {
  status: "executed";
  action: BrowserActionType;
  pageId: string;
  risk: BrowserRisk;
  url: string | null;
};

export type ConfirmationRequiredResult = {
  status: "confirmation_required";
  action: BrowserActionType;
  pageId: string;
  risk: "sensitive" | "irreversible";
  summary: string;
  confirmationToken: string;
  expiresAt: string;
};

export type BrowserActionResult = ExecutedActionResult | ConfirmationRequiredResult;

export type BrowserWaitCondition =
  | { type: "element"; target: ElementTarget; state: "visible" | "hidden" }
  | { type: "text"; value: string; state: "visible" | "hidden" }
  | { type: "url"; value: string; match: "exact" | "contains" };

export type PreparedBrowserAction = Readonly<{
  action: BrowserAction;
  risk: "sensitive" | "irreversible";
  summary: string;
  pageId: string;
  pageUrl: string;
  pageOrigin: string;
  documentVersion: number;
  elementFingerprint: string | null;
}>;
