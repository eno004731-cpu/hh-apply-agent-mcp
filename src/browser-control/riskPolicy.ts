import type { BrowserAction, BrowserRisk, ElementInspection } from "./types.js";

const RISK_ORDER: Record<BrowserRisk, number> = {
  read: 0,
  low: 1,
  sensitive: 2,
  irreversible: 3,
  critical: 4
};

const PAYMENT_PATTERN =
  /(?:оплат|купить|покупк|перевести деньги|денежн|оформить заказ|credit card|bank card|card number|cvv|cvc|(?:^|[\s([{])(?:pay|payment|purchase|checkout|transfer money|withdraw)(?:$|[\s)\]}:!?]))/i;
const PAYMENT_ENDPOINT_PATTERN =
  /(?:^|[/_.?-])(?:pay|payment|purchase|checkout|transfer|withdraw)(?:$|[/_.?-])/i;
const IRREVERSIBLE_PATTERN =
  /(?:удалить|отправить|опубликовать|откликнуться|подтвердить|разместить|(?:^|[\s([{])(?:submit|send|delete|remove|publish|post|apply|confirm)(?:$|[\s)\]}:!?]))/i;
const SENSITIVE_PATTERN =
  /(?:войти|выйти|сохранить|парол|код подтверждения|login|log in|logout|sign out|save|password|otp|secret)/i;

export function classifyBrowserAction(
  action: BrowserAction,
  inspection: ElementInspection | null,
  pageDirty: boolean
): BrowserRisk {
  let inferred = inferRisk(action, inspection, pageDirty);

  if (action.requestedRisk) {
    inferred = maxRisk(inferred, action.requestedRisk);
  }

  return inferred;
}

export function classifyElementForSnapshot(inspection: ElementInspection): BrowserRisk {
  return inferClickRisk(inspection);
}

export function maxRisk(left: BrowserRisk, right: BrowserRisk): BrowserRisk {
  return RISK_ORDER[left] >= RISK_ORDER[right] ? left : right;
}

export function isRiskGreater(candidate: BrowserRisk, baseline: BrowserRisk): boolean {
  return RISK_ORDER[candidate] > RISK_ORDER[baseline];
}

export function createActionSummary(
  action: BrowserAction,
  inspection: ElementInspection | null,
  origin: string
): string {
  if (action.type === "close") {
    return `Close browser page on ${origin}`;
  }

  const targetName = inspection?.name || inspection?.dataQa || inspection?.tag || "element";
  const verb = action.type === "click" ? "Click" : action.type === "fill" ? "Fill" : "Type into";
  return `${verb} “${targetName.slice(0, 120)}” on ${origin}`;
}

function inferRisk(
  action: BrowserAction,
  inspection: ElementInspection | null,
  pageDirty: boolean
): BrowserRisk {
  if (action.type === "close") {
    return pageDirty ? "sensitive" : "low";
  }

  if (!inspection) {
    return "sensitive";
  }

  if (action.type === "click") {
    return inferClickRisk(inspection);
  }

  const searchable = searchableText(inspection);

  if (
    PAYMENT_PATTERN.test(searchable) ||
    PAYMENT_ENDPOINT_PATTERN.test(inspection.formAction ?? "")
  ) {
    return "sensitive";
  }

  if (inspection.password || SENSITIVE_PATTERN.test(searchable)) {
    return "sensitive";
  }

  return "low";
}

function inferClickRisk(inspection: ElementInspection): BrowserRisk {
  const searchable = searchableText(inspection, inspection.type === "submit");

  if (
    PAYMENT_PATTERN.test(searchable) ||
    PAYMENT_ENDPOINT_PATTERN.test(inspection.formAction ?? "")
  ) {
    return "critical";
  }

  if (inspection.type === "submit" || IRREVERSIBLE_PATTERN.test(searchable)) {
    return "irreversible";
  }

  if (SENSITIVE_PATTERN.test(searchable)) {
    return "sensitive";
  }

  if (inspection.tag === "a" || inspection.role === "link") {
    return "low";
  }

  return inspection.role === "button" || inspection.tag === "button" ? "sensitive" : "low";
}

function searchableText(inspection: ElementInspection, includeFormText = false): string {
  return [
    inspection.name,
    inspection.type,
    inspection.dataQa,
    inspection.formAction,
    inspection.role,
    inspection.tag,
    includeFormText ? inspection.formText : null
  ]
    .filter(Boolean)
    .join(" ");
}
