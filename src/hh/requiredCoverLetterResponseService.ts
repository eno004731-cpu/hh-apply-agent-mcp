import type { Locator, Page } from "playwright";

import {
  AlreadyAppliedError,
  CoverLetterValueMismatchError,
  RequiredCoverLetterFormNotDetectedError,
  ResponseButtonNotFoundError,
  ResponseSubmitNotEnabledError,
  SubmissionOutcomeUnknownError
} from "../application/requiredCoverLetterResponseErrors.js";
import { hhRequiredCoverLetterSelectors, hhVacancySelectors } from "./selectors.js";

const FORM_TIMEOUT_MS = 10_000;
const SUCCESS_TIMEOUT_MS = 15_000;
const SUCCESS_POLL_INTERVAL_MS = 250;

export type ResponseSuccessMarker = "resume_delivered" | "view_topic";

export type RequiredCoverLetterBrowserResult =
  | {
      status: "dry_run_completed";
    }
  | {
      status: "submitted";
      successMarker: ResponseSuccessMarker;
    };

export type RequiredCoverLetterBrowserOptions = {
  vacancyId: string;
  dryRun: boolean;
};

export async function executeRequiredCoverLetterResponse(
  page: Page,
  coverLetter: string,
  options: RequiredCoverLetterBrowserOptions
): Promise<RequiredCoverLetterBrowserResult> {
  const responseButton = await findFirstVisible(
    page.locator(hhVacancySelectors.vacancyResponseLinkTop)
  );

  if (!responseButton) {
    const existingSuccessMarker = await detectResponseSuccessMarker(page);

    if (existingSuccessMarker) {
      throw new AlreadyAppliedError(options.vacancyId);
    }

    throw new ResponseButtonNotFoundError(options.vacancyId);
  }

  await responseButton.click();

  const dialog = page.locator(hhRequiredCoverLetterSelectors.dialog).first();
  const coverLetterField = dialog.locator(hhRequiredCoverLetterSelectors.field).first();

  try {
    await dialog.waitFor({ state: "visible", timeout: FORM_TIMEOUT_MS });
    await coverLetterField.waitFor({ state: "visible", timeout: FORM_TIMEOUT_MS });
  } catch {
    throw new RequiredCoverLetterFormNotDetectedError(options.vacancyId);
  }

  await coverLetterField.fill(coverLetter);

  if ((await coverLetterField.inputValue()) !== coverLetter) {
    throw new CoverLetterValueMismatchError(options.vacancyId);
  }

  const submitButton = dialog.locator(hhRequiredCoverLetterSelectors.submit).first();

  try {
    await submitButton.click({ trial: true, timeout: FORM_TIMEOUT_MS });
  } catch {
    throw new ResponseSubmitNotEnabledError(options.vacancyId);
  }

  if (options.dryRun) {
    return { status: "dry_run_completed" };
  }

  try {
    await submitButton.click({ timeout: FORM_TIMEOUT_MS });
  } catch (error) {
    const successMarker = await detectResponseSuccessMarker(page);

    if (successMarker) {
      return { status: "submitted", successMarker };
    }

    throw new SubmissionOutcomeUnknownError(options.vacancyId, error);
  }

  const successMarker = await waitForResponseSuccessMarker(page, SUCCESS_TIMEOUT_MS);

  if (!successMarker) {
    throw new SubmissionOutcomeUnknownError(options.vacancyId);
  }

  return { status: "submitted", successMarker };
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

export async function waitForResponseSuccessMarker(
  page: Page,
  timeoutMs: number
): Promise<ResponseSuccessMarker | null> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const marker = await detectResponseSuccessMarker(page);

    if (marker) {
      return marker;
    }

    await page.waitForTimeout(SUCCESS_POLL_INTERVAL_MS);
  }

  return detectResponseSuccessMarker(page);
}

export async function detectResponseSuccessMarker(
  page: Page
): Promise<ResponseSuccessMarker | null> {
  const resumeDelivered = page.getByText("Резюме доставлено", { exact: true }).first();

  if (await resumeDelivered.isVisible()) {
    return "resume_delivered";
  }

  const viewTopic = await findFirstVisible(page.locator(hhRequiredCoverLetterSelectors.viewTopic));
  return viewTopic ? "view_topic" : null;
}
