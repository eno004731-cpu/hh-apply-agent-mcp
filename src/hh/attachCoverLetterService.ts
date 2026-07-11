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
const STATE_TIMEOUT_MS = 10_000;
const STATE_POLL_INTERVAL_MS = 100;

export type AttachCoverLetterState = "available" | "already_attached" | "unavailable";

export type AttachCoverLetterBrowserResult =
  { status: "dry_run_completed" } | { status: "letter_attached" } | { status: "already_attached" };

export type AttachCoverLetterBrowserOptions = {
  vacancyId: string;
  dryRun: boolean;
  stateTimeoutMs?: number;
  formTimeoutMs?: number;
  successTimeoutMs?: number;
};

export async function inspectAttachCoverLetterState(
  page: Page,
  timeoutMs = STATE_TIMEOUT_MS,
  pollIntervalMs = STATE_POLL_INTERVAL_MS
): Promise<AttachCoverLetterState> {
  const deadline = Date.now() + timeoutMs;

  do {
    if (await findFirstVisible(page.locator(hhAttachCoverLetterSelectors.openButton))) {
      return "available";
    }

    if (await hasAttachmentSuccessMarker(page)) {
      return "already_attached";
    }

    if (Date.now() >= deadline) {
      return "unavailable";
    }

    await page.waitForTimeout(pollIntervalMs);
  } while (true);
}

export async function executeAttachCoverLetter(
  page: Page,
  coverLetter: string,
  options: AttachCoverLetterBrowserOptions
): Promise<AttachCoverLetterBrowserResult> {
  const state = await inspectAttachCoverLetterState(page, options.stateTimeoutMs);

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

  return executeOpenAttachCoverLetterDialog(page, coverLetter, options);
}

export async function executeOpenAttachCoverLetterDialog(
  page: Page,
  coverLetter: string,
  options: AttachCoverLetterBrowserOptions
): Promise<AttachCoverLetterBrowserResult> {
  const formTimeoutMs = options.formTimeoutMs ?? FORM_TIMEOUT_MS;
  const form = await waitForAttachDialog(page, formTimeoutMs);

  if (!form) {
    throw new AttachCoverLetterFormNotDetectedError(options.vacancyId);
  }

  const { dialog, field } = form;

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

async function waitForAttachDialog(
  page: Page,
  timeoutMs: number
): Promise<{ dialog: Locator; field: Locator } | null> {
  const deadline = Date.now() + timeoutMs;

  do {
    const dialogs = page.locator(hhAttachCoverLetterSelectors.dialog);
    const dialogCount = await dialogs.count();

    for (let index = 0; index < dialogCount; index += 1) {
      const dialog = dialogs.nth(index);

      if (!(await dialog.isVisible())) {
        continue;
      }

      const field = await findFirstVisible(dialog.locator(hhAttachCoverLetterSelectors.field));

      if (field) {
        return { dialog, field };
      }
    }

    if (Date.now() >= deadline) {
      return null;
    }

    await page.waitForTimeout(POLL_INTERVAL_MS);
  } while (true);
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
