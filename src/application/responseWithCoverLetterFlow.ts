import type { Page } from "playwright";

import { config } from "../config/env.js";
import type { EmployerQuestion } from "../hh/employerQuestion.js";
import {
  executeResponseWithCoverLetter,
  inspectResponseStartState,
  type ResponseStartState,
  type ResponseWithCoverLetterBrowserOptions,
  type ResponseWithCoverLetterBrowserResult
} from "../hh/responseWithCoverLetterService.js";
import { inspectVacancyPage, type InspectVacancyPageResult } from "./inspectVacancyFlow.js";
import {
  confirmationTokenStore,
  hashCoverLetter,
  type ConfirmationTokenStore,
  type ResponseExecutionMode
} from "./confirmationTokenStore.js";
import {
  assertCoverLetterLength,
  normalizeCoverLetter,
  requireVacancyId,
  resolveCoverLetterMaxLength
} from "./coverLetterPolicy.js";
import {
  InvalidConfirmationTokenError,
  ResponseButtonNotFoundError,
  VacancyChangedError
} from "./requiredCoverLetterResponseErrors.js";
import type { PrepareRequiredCoverLetterResponseResult } from "./requiredCoverLetterResponseFlow.js";
import {
  ResponseFlowNotApplicableError,
  ResponseLetterRequirementUnknownError
} from "./responseWithCoverLetterErrors.js";

export type PrepareResponseWithCoverLetterInput = {
  url: string;
  coverLetter: string;
  executionMode?: ResponseExecutionMode;
};

type ResponseWithCoverLetterPreview = {
  vacancyId: string;
  url: string;
  title: string;
  companyName: string | null;
  coverLetter: string;
  coverLetterHash: string;
  coverLetterMaxLength: number;
  executionMode: ResponseExecutionMode;
};

export type PrepareResponseWithCoverLetterResult =
  | {
      status: "prepared";
      confirmationToken: string;
      expiresAt: string;
      preview: ResponseWithCoverLetterPreview;
    }
  | {
      status: "required_cover_letter";
      requiredResponse: PrepareRequiredCoverLetterResponseResult;
    }
  | {
      status: "already_applied";
      vacancyId: string;
      url: string;
      title: string;
      companyName: string | null;
    };

export type ResponseWithCoverLetterResult =
  | { status: "dry_run_completed"; vacancyId: string; submitted: false }
  | {
      status: "questions_detected";
      vacancyId: string;
      submitted: false;
      questions: EmployerQuestion[];
    }
  | { status: "response_form_opened"; vacancyId: string; submitted: false }
  | { status: "resume_submitted"; vacancyId: string; submitted: true }
  | {
      status: "response_submitted_with_letter";
      vacancyId: string;
      submitted: true;
      letterAttached: true;
      method: "initial_form" | "post_response";
    }
  | {
      status: "resume_submitted_letter_unavailable";
      vacancyId: string;
      submitted: true;
      letterAttached: false;
    }
  | {
      status: "resume_submitted_letter_outcome_unknown";
      vacancyId: string;
      submitted: true;
      letterAttached: null;
    }
  | { status: "already_applied"; vacancyId: string; submitted: false };

export type ResponseWithCoverLetterDependencies = {
  inspectVacancyPage: (url: string) => Promise<InspectVacancyPageResult>;
  inspectStartState: (page: Page) => Promise<ResponseStartState>;
  executeResponse: (
    page: Page,
    coverLetter: string,
    options: ResponseWithCoverLetterBrowserOptions
  ) => Promise<ResponseWithCoverLetterBrowserResult>;
  tokenStore: ConfirmationTokenStore;
  dryRun: boolean;
};

const defaultDependencies: ResponseWithCoverLetterDependencies = {
  inspectVacancyPage,
  inspectStartState: inspectResponseStartState,
  executeResponse: executeResponseWithCoverLetter,
  tokenStore: confirmationTokenStore,
  dryRun: config.DRY_RUN
};

export async function prepareResponseWithCoverLetter(
  input: PrepareResponseWithCoverLetterInput
): Promise<PrepareResponseWithCoverLetterResult> {
  return prepareResponseWithCoverLetterWithDependencies(input, defaultDependencies);
}

export async function submitResponseWithCoverLetter(
  confirmationToken: string
): Promise<ResponseWithCoverLetterResult> {
  return submitResponseWithCoverLetterWithDependencies(confirmationToken, defaultDependencies);
}

export async function prepareResponseWithCoverLetterWithDependencies(
  input: PrepareResponseWithCoverLetterInput,
  dependencies: ResponseWithCoverLetterDependencies
): Promise<PrepareResponseWithCoverLetterResult> {
  const coverLetter = normalizeCoverLetter(input.coverLetter);
  const inspection = await dependencies.inspectVacancyPage(input.url);
  const vacancyId = requireVacancyId(inspection.vacancy);
  const coverLetterMaxLength = resolveCoverLetterMaxLength(inspection.vacancy);
  assertCoverLetterLength(coverLetter, coverLetterMaxLength);

  if (inspection.vacancy.responseLetterRequired === null) {
    throw new ResponseLetterRequirementUnknownError(vacancyId);
  }

  if (inspection.vacancy.responseLetterRequired) {
    const created = dependencies.tokenStore.create({
      purpose: "required_response",
      vacancyId,
      url: inspection.vacancy.url,
      coverLetter
    });

    return {
      status: "required_cover_letter",
      requiredResponse: {
        confirmationToken: created.confirmationToken,
        expiresAt: created.expiresAt,
        preview: {
          vacancyId,
          url: inspection.vacancy.url,
          title: inspection.vacancy.title,
          companyName: inspection.vacancy.companyName,
          coverLetter,
          coverLetterHash: created.draft.coverLetterHash,
          responseLetterRequired: true,
          coverLetterMaxLength
        }
      }
    };
  }

  const startState = await dependencies.inspectStartState(inspection.page);

  if (startState === "already_applied") {
    return {
      status: "already_applied",
      vacancyId,
      url: inspection.vacancy.url,
      title: inspection.vacancy.title,
      companyName: inspection.vacancy.companyName
    };
  }

  if (startState === "unavailable") {
    throw new ResponseButtonNotFoundError(vacancyId);
  }

  const executionMode = input.executionMode ?? "full";
  const created = dependencies.tokenStore.create({
    purpose: "response_with_cover_letter",
    vacancyId,
    url: inspection.vacancy.url,
    coverLetter,
    executionMode
  });

  return {
    status: "prepared",
    confirmationToken: created.confirmationToken,
    expiresAt: created.expiresAt,
    preview: {
      vacancyId,
      url: inspection.vacancy.url,
      title: inspection.vacancy.title,
      companyName: inspection.vacancy.companyName,
      coverLetter,
      coverLetterHash: created.draft.coverLetterHash,
      coverLetterMaxLength,
      executionMode
    }
  };
}

export async function submitResponseWithCoverLetterWithDependencies(
  confirmationToken: string,
  dependencies: ResponseWithCoverLetterDependencies
): Promise<ResponseWithCoverLetterResult> {
  const draft = dependencies.tokenStore.consume(confirmationToken, "response_with_cover_letter");

  if (
    draft.purpose !== "response_with_cover_letter" ||
    hashCoverLetter(draft.coverLetter) !== draft.coverLetterHash
  ) {
    throw new InvalidConfirmationTokenError();
  }

  const inspection = await dependencies.inspectVacancyPage(draft.url);

  if (inspection.vacancy.vacancyId !== draft.vacancyId) {
    throw new VacancyChangedError(draft.vacancyId, inspection.vacancy.vacancyId);
  }

  if (inspection.vacancy.responseLetterRequired !== false) {
    throw new ResponseFlowNotApplicableError(
      draft.vacancyId,
      inspection.vacancy.responseLetterRequired
    );
  }

  assertCoverLetterLength(draft.coverLetter, resolveCoverLetterMaxLength(inspection.vacancy));

  const startState = await dependencies.inspectStartState(inspection.page);

  if (startState === "already_applied") {
    return { status: "already_applied", vacancyId: draft.vacancyId, submitted: false };
  }

  if (startState === "unavailable") {
    throw new ResponseButtonNotFoundError(draft.vacancyId);
  }

  const browserResult = await dependencies.executeResponse(inspection.page, draft.coverLetter, {
    vacancyId: draft.vacancyId,
    executionMode: draft.executionMode,
    dryRun: dependencies.dryRun
  });

  return mapBrowserResult(browserResult, draft.vacancyId);
}

function mapBrowserResult(
  result: ResponseWithCoverLetterBrowserResult,
  vacancyId: string
): ResponseWithCoverLetterResult {
  switch (result.status) {
    case "dry_run_completed":
      return { status: result.status, vacancyId, submitted: false };
    case "questions_detected":
      return { status: result.status, vacancyId, submitted: false, questions: result.questions };
    case "response_form_opened":
      return { status: result.status, vacancyId, submitted: false };
    case "resume_submitted":
      return { status: result.status, vacancyId, submitted: true };
    case "response_submitted_with_letter":
      return {
        status: result.status,
        vacancyId,
        submitted: true,
        letterAttached: true,
        method: result.method
      };
    case "resume_submitted_letter_unavailable":
      return {
        status: result.status,
        vacancyId,
        submitted: true,
        letterAttached: false
      };
    case "resume_submitted_letter_outcome_unknown":
      return {
        status: result.status,
        vacancyId,
        submitted: true,
        letterAttached: null
      };
    case "already_applied":
      return { status: result.status, vacancyId, submitted: false };
  }
}
