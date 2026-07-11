import type { Page } from "playwright";

import { config } from "../config/env.js";
import {
  executeAttachCoverLetter,
  inspectAttachCoverLetterState,
  type AttachCoverLetterBrowserOptions,
  type AttachCoverLetterBrowserResult,
  type AttachCoverLetterState
} from "../hh/attachCoverLetterService.js";
import { inspectVacancyPage, type InspectVacancyPageResult } from "./inspectVacancyFlow.js";
import { AttachCoverLetterUnavailableError } from "./attachCoverLetterErrors.js";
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
  VacancyChangedError
} from "./requiredCoverLetterResponseErrors.js";

export type PrepareAttachCoverLetterInput = {
  url: string;
  coverLetter: string;
};

export type PrepareAttachCoverLetterResult =
  | {
      status: "prepared";
      confirmationToken: string;
      expiresAt: string;
      preview: AttachCoverLetterPreview;
    }
  | {
      status: "already_attached";
      vacancyId: string;
      url: string;
      title: string;
      companyName: string | null;
    };

export type AttachCoverLetterPreview = {
  vacancyId: string;
  url: string;
  title: string;
  companyName: string | null;
  coverLetter: string;
  coverLetterHash: string;
  coverLetterMaxLength: number;
};

export type AttachCoverLetterResult =
  | {
      status: "dry_run_completed";
      vacancyId: string;
      filled: true;
      submitted: false;
    }
  | {
      status: "letter_attached";
      vacancyId: string;
      submitted: true;
    }
  | {
      status: "already_attached";
      vacancyId: string;
      submitted: false;
    };

export type AttachCoverLetterDependencies = {
  inspectVacancyPage: (url: string) => Promise<InspectVacancyPageResult>;
  inspectState: (page: Page) => Promise<AttachCoverLetterState>;
  executeAttachment: (
    page: Page,
    coverLetter: string,
    options: AttachCoverLetterBrowserOptions
  ) => Promise<AttachCoverLetterBrowserResult>;
  tokenStore: ConfirmationTokenStore;
  dryRun: boolean;
};

const defaultDependencies: AttachCoverLetterDependencies = {
  inspectVacancyPage,
  inspectState: inspectAttachCoverLetterState,
  executeAttachment: executeAttachCoverLetter,
  tokenStore: confirmationTokenStore,
  dryRun: config.DRY_RUN
};

export async function prepareAttachCoverLetter(
  input: PrepareAttachCoverLetterInput
): Promise<PrepareAttachCoverLetterResult> {
  return prepareAttachCoverLetterWithDependencies(input, defaultDependencies);
}

export async function submitAttachCoverLetter(
  confirmationToken: string
): Promise<AttachCoverLetterResult> {
  return submitAttachCoverLetterWithDependencies(confirmationToken, defaultDependencies);
}

export async function prepareAttachCoverLetterWithDependencies(
  input: PrepareAttachCoverLetterInput,
  dependencies: AttachCoverLetterDependencies
): Promise<PrepareAttachCoverLetterResult> {
  const coverLetter = normalizeCoverLetter(input.coverLetter);
  const inspection = await dependencies.inspectVacancyPage(input.url);
  const vacancyId = requireVacancyId(inspection.vacancy);
  const state = await dependencies.inspectState(inspection.page);

  if (state === "already_attached") {
    return {
      status: "already_attached",
      vacancyId,
      url: inspection.vacancy.url,
      title: inspection.vacancy.title,
      companyName: inspection.vacancy.companyName
    };
  }

  if (state === "unavailable") {
    throw new AttachCoverLetterUnavailableError(vacancyId);
  }

  const coverLetterMaxLength = resolveCoverLetterMaxLength(inspection.vacancy);
  assertCoverLetterLength(coverLetter, coverLetterMaxLength);

  const created = dependencies.tokenStore.create({
    purpose: "attach_after_response",
    vacancyId,
    url: inspection.vacancy.url,
    coverLetter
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
      coverLetterMaxLength
    }
  };
}

export async function submitAttachCoverLetterWithDependencies(
  confirmationToken: string,
  dependencies: AttachCoverLetterDependencies
): Promise<AttachCoverLetterResult> {
  const draft = dependencies.tokenStore.consume(confirmationToken, "attach_after_response");

  if (hashCoverLetter(draft.coverLetter) !== draft.coverLetterHash) {
    throw new InvalidConfirmationTokenError();
  }

  const inspection = await dependencies.inspectVacancyPage(draft.url);

  if (inspection.vacancy.vacancyId !== draft.vacancyId) {
    throw new VacancyChangedError(draft.vacancyId, inspection.vacancy.vacancyId);
  }

  assertCoverLetterLength(draft.coverLetter, resolveCoverLetterMaxLength(inspection.vacancy));

  const state = await dependencies.inspectState(inspection.page);

  if (state === "already_attached") {
    return {
      status: "already_attached",
      vacancyId: draft.vacancyId,
      submitted: false
    };
  }

  if (state === "unavailable") {
    throw new AttachCoverLetterUnavailableError(draft.vacancyId);
  }

  const browserResult = await dependencies.executeAttachment(inspection.page, draft.coverLetter, {
    vacancyId: draft.vacancyId,
    dryRun: dependencies.dryRun
  });

  return mapBrowserResult(browserResult, draft.vacancyId);
}

function mapBrowserResult(
  result: AttachCoverLetterBrowserResult,
  vacancyId: string
): AttachCoverLetterResult {
  if (result.status === "dry_run_completed") {
    return {
      status: "dry_run_completed",
      vacancyId,
      filled: true,
      submitted: false
    };
  }

  if (result.status === "already_attached") {
    return {
      status: "already_attached",
      vacancyId,
      submitted: false
    };
  }

  return {
    status: "letter_attached",
    vacancyId,
    submitted: true
  };
}
