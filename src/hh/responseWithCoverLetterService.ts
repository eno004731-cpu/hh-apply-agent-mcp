import type { Locator, Page } from "playwright";

import {
  AttachCoverLetterFormNotDetectedError,
  AttachCoverLetterSubmitNotEnabledError,
  AttachCoverLetterUnavailableError,
  CoverLetterAttachmentOutcomeUnknownError
} from "../application/attachCoverLetterErrors.js";
import {
  CoverLetterValueMismatchError,
  ResponseButtonNotFoundError,
  ResponseSubmitNotEnabledError,
  SubmissionOutcomeUnknownError
} from "../application/requiredCoverLetterResponseErrors.js";
import { ResponseUiNotRecognizedError } from "../application/responseWithCoverLetterErrors.js";
import type { ResponseExecutionMode } from "../application/confirmationTokenStore.js";
import {
  executeAttachCoverLetter,
  inspectAttachCoverLetterState
} from "./attachCoverLetterService.js";
import type { EmployerQuestion } from "./employerQuestion.js";
import { extractEmployerQuestions } from "./employerQuestionParser.js";
import {
  detectResponseSuccessMarker,
  waitForResponseSuccessMarker
} from "./requiredCoverLetterResponseService.js";
import {
  hhAttachCoverLetterSelectors,
  hhEmployerQuestionSelectors,
  hhRequiredCoverLetterSelectors,
  hhVacancySelectors
} from "./selectors.js";

const CLASSIFICATION_TIMEOUT_MS = 10_000;
const CLASSIFICATION_POLL_INTERVAL_MS = 50;
const ATTACH_WINDOW_MS = 3_000;
const FORM_TIMEOUT_MS = 10_000;
const SUCCESS_TIMEOUT_MS = 15_000;

export type ResponseStartState = "available" | "already_applied" | "unavailable";

export type ResponseWithCoverLetterBrowserResult =
  | { status: "dry_run_completed" }
  | { status: "questions_detected"; questions: EmployerQuestion[] }
  | { status: "response_form_opened" }
  | { status: "resume_submitted" }
  | {
      status: "response_submitted_with_letter";
      method: "initial_form" | "post_response";
    }
  | { status: "resume_submitted_letter_unavailable" }
  | { status: "resume_submitted_letter_outcome_unknown" }
  | { status: "already_applied" };

export type ResponseWithCoverLetterBrowserOptions = {
  vacancyId: string;
  executionMode: ResponseExecutionMode;
  dryRun: boolean;
  classificationTimeoutMs?: number;
  attachWindowMs?: number;
  formTimeoutMs?: number;
  successTimeoutMs?: number;
};

type PostClickState =
  | { kind: "questions"; questions: EmployerQuestion[] }
  | { kind: "response_dialog"; dialog: Locator; field: Locator }
  | { kind: "attach_available" }
  | { kind: "resume_delivered" };

export async function inspectResponseStartState(page: Page): Promise<ResponseStartState> {
  const attachState = await inspectAttachCoverLetterState(page, 0);

  if (attachState !== "unavailable" || (await detectResponseSuccessMarker(page))) {
    return "already_applied";
  }

  if (await findFirstVisible(page.locator(hhVacancySelectors.vacancyResponseLinkTop))) {
    return "available";
  }

  return "unavailable";
}

export async function executeResponseWithCoverLetter(
  page: Page,
  coverLetter: string,
  options: ResponseWithCoverLetterBrowserOptions
): Promise<ResponseWithCoverLetterBrowserResult> {
  const startState = await inspectResponseStartState(page);

  if (startState === "already_applied") {
    return { status: "already_applied" };
  }

  if (startState === "unavailable") {
    throw new ResponseButtonNotFoundError(options.vacancyId);
  }

  if (options.dryRun) {
    return { status: "dry_run_completed" };
  }

  const responseButton = await findFirstVisible(
    page.locator(hhVacancySelectors.vacancyResponseLinkTop)
  );

  if (!responseButton) {
    throw new ResponseButtonNotFoundError(options.vacancyId);
  }

  await responseButton.click();

  const state = await waitForPostClickState(
    page,
    options.classificationTimeoutMs ?? CLASSIFICATION_TIMEOUT_MS
  );

  if (!state) {
    throw new ResponseUiNotRecognizedError(options.vacancyId);
  }

  if (state.kind === "questions") {
    return { status: "questions_detected", questions: state.questions };
  }

  if (options.executionMode === "start_only") {
    return state.kind === "response_dialog"
      ? { status: "response_form_opened" }
      : { status: "resume_submitted" };
  }

  if (state.kind === "response_dialog") {
    await submitInitialResponseDialog(page, state.dialog, state.field, coverLetter, options);

    return {
      status: "response_submitted_with_letter",
      method: "initial_form"
    };
  }

  return attachAfterSubmittedResponse(page, coverLetter, options);
}

async function waitForPostClickState(
  page: Page,
  timeoutMs: number
): Promise<PostClickState | null> {
  const deadline = Date.now() + timeoutMs;

  do {
    const visibleQuestionBody = await findFirstVisible(
      page.locator(hhEmployerQuestionSelectors.body)
    );

    if (visibleQuestionBody) {
      return { kind: "questions", questions: await extractEmployerQuestions(page) };
    }

    const responseDialog = await findVisibleResponseDialog(page);

    if (responseDialog) {
      return { kind: "response_dialog", ...responseDialog };
    }

    // The attachment action must win over the generic delivered marker.
    if (await findFirstVisible(page.locator(hhAttachCoverLetterSelectors.openButton))) {
      return { kind: "attach_available" };
    }

    if (await detectResponseSuccessMarker(page)) {
      return { kind: "resume_delivered" };
    }

    if (Date.now() >= deadline) {
      return null;
    }

    await page.waitForTimeout(CLASSIFICATION_POLL_INTERVAL_MS);
  } while (true);
}

async function submitInitialResponseDialog(
  page: Page,
  dialog: Locator,
  field: Locator,
  coverLetter: string,
  options: ResponseWithCoverLetterBrowserOptions
): Promise<void> {
  const formTimeoutMs = options.formTimeoutMs ?? FORM_TIMEOUT_MS;

  await field.fill(coverLetter);

  if ((await field.inputValue()) !== coverLetter) {
    throw new CoverLetterValueMismatchError(options.vacancyId);
  }

  const submit = await findFirstVisible(dialog.locator(hhRequiredCoverLetterSelectors.submit));

  if (!submit) {
    throw new ResponseSubmitNotEnabledError(options.vacancyId);
  }

  try {
    await submit.click({ trial: true, timeout: formTimeoutMs });
  } catch {
    throw new ResponseSubmitNotEnabledError(options.vacancyId);
  }

  try {
    await submit.click({ timeout: formTimeoutMs });
  } catch (error) {
    if (await detectResponseSuccessMarker(page)) {
      return;
    }

    throw new SubmissionOutcomeUnknownError(options.vacancyId, error);
  }

  if (!(await waitForResponseSuccessMarker(page, options.successTimeoutMs ?? SUCCESS_TIMEOUT_MS))) {
    throw new SubmissionOutcomeUnknownError(options.vacancyId);
  }
}

async function attachAfterSubmittedResponse(
  page: Page,
  coverLetter: string,
  options: ResponseWithCoverLetterBrowserOptions
): Promise<ResponseWithCoverLetterBrowserResult> {
  const state = await inspectAttachCoverLetterState(
    page,
    options.attachWindowMs ?? ATTACH_WINDOW_MS,
    CLASSIFICATION_POLL_INTERVAL_MS
  );

  if (state === "already_attached") {
    return {
      status: "response_submitted_with_letter",
      method: "post_response"
    };
  }

  if (state === "unavailable") {
    return { status: "resume_submitted_letter_unavailable" };
  }

  try {
    const attachOptions = {
      vacancyId: options.vacancyId,
      dryRun: false,
      stateTimeoutMs: 0,
      ...(options.formTimeoutMs === undefined ? {} : { formTimeoutMs: options.formTimeoutMs }),
      ...(options.successTimeoutMs === undefined
        ? {}
        : { successTimeoutMs: options.successTimeoutMs })
    };
    const result = await executeAttachCoverLetter(page, coverLetter, attachOptions);

    return result.status === "letter_attached" || result.status === "already_attached"
      ? {
          status: "response_submitted_with_letter",
          method: "post_response"
        }
      : { status: "resume_submitted_letter_unavailable" };
  } catch (error) {
    if (error instanceof CoverLetterAttachmentOutcomeUnknownError) {
      return { status: "resume_submitted_letter_outcome_unknown" };
    }

    if (
      error instanceof AttachCoverLetterUnavailableError ||
      error instanceof AttachCoverLetterFormNotDetectedError ||
      error instanceof AttachCoverLetterSubmitNotEnabledError
    ) {
      return { status: "resume_submitted_letter_unavailable" };
    }

    throw error;
  }
}

async function findVisibleResponseDialog(
  page: Page
): Promise<{ dialog: Locator; field: Locator } | null> {
  const dialogs = page.locator(hhRequiredCoverLetterSelectors.dialog);
  const count = await dialogs.count();

  for (let index = 0; index < count; index += 1) {
    const dialog = dialogs.nth(index);

    if (!(await dialog.isVisible())) {
      continue;
    }

    const field = await findFirstVisible(dialog.locator(hhRequiredCoverLetterSelectors.field));

    if (field) {
      return { dialog, field };
    }
  }

  return null;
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
