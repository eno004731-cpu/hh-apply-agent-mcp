import type { Page } from "playwright";

import { config } from "../config/env.js";
import {
  executeRequiredCoverLetterResponse,
  type RequiredCoverLetterBrowserOptions,
  type RequiredCoverLetterBrowserResult,
  type ResponseSuccessMarker
} from "../hh/requiredCoverLetterResponseService.js";
import {
  inspectVacancy,
  inspectVacancyPage,
  type InspectVacancyPageResult,
  type InspectVacancyResult
} from "./inspectVacancyFlow.js";
import {
  confirmationTokenStore,
  hashCoverLetter,
  type ConfirmationTokenStore
} from "./confirmationTokenStore.js";
import {
  assertCoverLetterLength,
  normalizeCoverLetter,
  requireVacancyId,
  resolveCoverLetterMaxLength
} from "./coverLetterPolicy.js";
import {
  InvalidConfirmationTokenError,
  RequiredCoverLetterNotDetectedError,
  VacancyChangedError
} from "./requiredCoverLetterResponseErrors.js";

export type PrepareRequiredCoverLetterResponseInput = {
  url: string;
  coverLetter: string;
};

export type PrepareRequiredCoverLetterResponseResult = {
  confirmationToken: string;
  expiresAt: string;
  preview: {
    vacancyId: string;
    url: string;
    title: string;
    companyName: string | null;
    coverLetter: string;
    coverLetterHash: string;
    responseLetterRequired: true;
    coverLetterMaxLength: number;
  };
};

export type RequiredCoverLetterResponseResult =
  | {
      status: "dry_run_completed";
      vacancyId: string;
      filled: true;
      submitted: false;
    }
  | {
      status: "submitted";
      vacancyId: string;
      submitted: true;
      successMarker: ResponseSuccessMarker;
    };

export type RequiredCoverLetterResponseDependencies = {
  inspectVacancy: (url: string) => Promise<InspectVacancyResult>;
  inspectVacancyPage: (url: string) => Promise<InspectVacancyPageResult>;
  tokenStore: ConfirmationTokenStore;
  executeResponse: (
    page: Page,
    coverLetter: string,
    options: RequiredCoverLetterBrowserOptions
  ) => Promise<RequiredCoverLetterBrowserResult>;
  dryRun: boolean;
};

const defaultDependencies: RequiredCoverLetterResponseDependencies = {
  inspectVacancy,
  inspectVacancyPage,
  tokenStore: confirmationTokenStore,
  executeResponse: executeRequiredCoverLetterResponse,
  dryRun: config.DRY_RUN
};

export async function prepareRequiredCoverLetterResponse(
  input: PrepareRequiredCoverLetterResponseInput
): Promise<PrepareRequiredCoverLetterResponseResult> {
  return prepareRequiredCoverLetterResponseWithDependencies(input, defaultDependencies);
}

export async function submitRequiredCoverLetterResponse(
  confirmationToken: string
): Promise<RequiredCoverLetterResponseResult> {
  return submitRequiredCoverLetterResponseWithDependencies(confirmationToken, defaultDependencies);
}

export async function prepareRequiredCoverLetterResponseWithDependencies(
  input: PrepareRequiredCoverLetterResponseInput,
  dependencies: RequiredCoverLetterResponseDependencies
): Promise<PrepareRequiredCoverLetterResponseResult> {
  const coverLetter = normalizeCoverLetter(input.coverLetter);
  const inspection = await dependencies.inspectVacancy(input.url);
  const vacancyId = requireVacancyId(inspection.vacancy);
  assertRequiredCoverLetter(inspection.vacancy, vacancyId);

  const coverLetterMaxLength = resolveCoverLetterMaxLength(inspection.vacancy);
  assertCoverLetterLength(coverLetter, coverLetterMaxLength);

  const created = dependencies.tokenStore.create({
    purpose: "required_response",
    vacancyId,
    url: inspection.vacancy.url,
    coverLetter
  });

  return {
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
  };
}

export async function submitRequiredCoverLetterResponseWithDependencies(
  confirmationToken: string,
  dependencies: RequiredCoverLetterResponseDependencies
): Promise<RequiredCoverLetterResponseResult> {
  const draft = dependencies.tokenStore.consume(confirmationToken, "required_response");

  if (hashCoverLetter(draft.coverLetter) !== draft.coverLetterHash) {
    throw new InvalidConfirmationTokenError();
  }

  const inspection = await dependencies.inspectVacancyPage(draft.url);
  const actualVacancyId = inspection.vacancy.vacancyId;

  if (actualVacancyId !== draft.vacancyId) {
    throw new VacancyChangedError(draft.vacancyId, actualVacancyId);
  }

  assertRequiredCoverLetter(inspection.vacancy, draft.vacancyId);
  assertCoverLetterLength(draft.coverLetter, resolveCoverLetterMaxLength(inspection.vacancy));

  const browserResult = await dependencies.executeResponse(inspection.page, draft.coverLetter, {
    vacancyId: draft.vacancyId,
    dryRun: dependencies.dryRun
  });

  if (browserResult.status === "dry_run_completed") {
    return {
      status: "dry_run_completed",
      vacancyId: draft.vacancyId,
      filled: true,
      submitted: false
    };
  }

  return {
    status: "submitted",
    vacancyId: draft.vacancyId,
    submitted: true,
    successMarker: browserResult.successMarker
  };
}

function assertRequiredCoverLetter(
  vacancy: InspectVacancyResult["vacancy"],
  vacancyId: string
): void {
  if (vacancy.responseLetterRequired !== true) {
    throw new RequiredCoverLetterNotDetectedError(vacancyId, vacancy.responseLetterRequired);
  }
}
