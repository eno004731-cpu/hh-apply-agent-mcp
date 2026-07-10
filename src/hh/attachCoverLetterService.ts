import type { Locator, Page } from "playwright";

import {
  AttachCoverLetterFormNotDetectedError,
  AttachCoverLetterSubmitNotEnabledError,
  AttachCoverLetterUnavailableError,
  AttachCoverLetterValueMismatchError,
  CoverLetterAttachmentOutcomeUnknownError
} from "../application/attachCoverLetterErrors.js";
import { hhAttachCoverLetterSelectors } from "./selectors.js";

const FORM_TIMEOUT_MS = 10_000;
const SUCCESS_TIMEOUT_MS = 15_000;
const POLL_INTERVAL_MS = 250;

export type AttachCoverLetterState = "available" | "already_attached" | "unavailable";

export type AttachCoverLetterBrowserResult =
  { status: "dry_run_completed" } | { status: "letter_attached" } | { status: "already_attached" };

export type AttachCoverLetterBrowserOptions = {
  vacancyId: string;
  dryRun: boolean;
  formTimeoutMs?: number;
  successTimeoutMs?: number;
};

export async function inspectAttachCoverLetterState(page: Page): Promise<AttachCoverLetterState> {
  if (await findFirstVisible(page.locator(hhAttachCoverLetterSelectors.openButton))) {
    return "available";
  }

  return (await hasAttachmentSuccessMarker(page)) ? "already_attached" : "unavailable";
}

export async function executeAttachCoverLetter(
  page: Page,
  coverLetter: string,
  options: AttachCoverLetterBrowserOptions
): Promise<AttachCoverLetterBrowserResult> {
  const state = await inspectAttachCoverLetterState(page);
  const formTimeoutMs = options.formTimeoutMs ?? FORM_TIMEOUT_MS;

  if (state === "already_attached") {
    return { status: "already_attached" };
  }

  if (state === "unavailable") {
    throw new AttachCoverLetterUnavailableError(options.vacancyId);
  }

  const openButton = await findFirstVisible(page.locator(hhAttachCoverLetterSelectors.openButton));

  if (!openButton) {
    throw new AttachCoverLetterUnavailableError(options.vacancyId);
  }

  await openButton.click();

  const dialog = await waitForFirstVisible(
    page,
    page.locator(hhAttachCoverLetterSelectors.dialog),
    formTimeoutMs
  );

  if (!dialog) {
    throw new AttachCoverLetterFormNotDetectedError(options.vacancyId);
  }

  const field = await waitForFirstVisible(
    page,
    dialog.locator(hhAttachCoverLetterSelectors.field),
    formTimeoutMs
  );

  if (!field) {
    throw new AttachCoverLetterFormNotDetectedError(options.vacancyId);
  }

  await field.fill(coverLetter);

  if ((await field.inputValue()) !== coverLetter) {
    throw new AttachCoverLetterValueMismatchError(options.vacancyId);
  }

  const submit = await waitForFirstVisible(
    page,
    dialog.locator(hhAttachCoverLetterSelectors.submit),
    formTimeoutMs
  );

  if (!submit) {
    throw new AttachCoverLetterSubmitNotEnabledError(options.vacancyId);
  }

  try {
    await submit.click({ trial: true, timeout: formTimeoutMs });
  } catch {
    throw new AttachCoverLetterSubmitNotEnabledError(options.vacancyId);
  }

  if (options.dryRun) {
    return { status: "dry_run_completed" };
  }

  try {
    await submit.click({ timeout: formTimeoutMs });
  } catch (error) {
    if (await hasAttachmentSuccessMarker(page)) {
      return { status: "letter_attached" };
    }

    throw new CoverLetterAttachmentOutcomeUnknownError(options.vacancyId, error);
  }

  if (
    !(await waitForAttachmentSuccessMarker(page, options.successTimeoutMs ?? SUCCESS_TIMEOUT_MS))
  ) {
    throw new CoverLetterAttachmentOutcomeUnknownError(options.vacancyId);
  }

  return { status: "letter_attached" };
}

async function waitForAttachmentSuccessMarker(page: Page, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (await hasAttachmentSuccessMarker(page)) {
      return true;
    }

    await page.waitForTimeout(POLL_INTERVAL_MS);
  }

  return hasAttachmentSuccessMarker(page);
}

async function hasAttachmentSuccessMarker(page: Page): Promise<boolean> {
  for (const text of [
    "Сопроводительное письмо отправлено",
    "Вы приложили к отклику сопроводительное письмо"
  ]) {
    if (await page.getByText(text, { exact: true }).first().isVisible()) {
      return true;
    }
  }

  return false;
}

async function waitForFirstVisible(
  page: Page,
  locator: Locator,
  timeoutMs: number
): Promise<Locator | null> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const visible = await findFirstVisible(locator);

    if (visible) {
      return visible;
    }

    await page.waitForTimeout(POLL_INTERVAL_MS);
  }

  return findFirstVisible(locator);
}

async function findFirstVisible(locator: Locator): Promise<Locator | null> {
  const count = await locator.count();

  for (let index = 0; index < count; index += 1) {
    const candidate = locator.nth(index);

    if (await candidate.isVisible()) {
      return candidate;
    }
  }

  return null;
}
