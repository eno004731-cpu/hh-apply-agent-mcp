import { CoverLetterResponseError } from "./coverLetterResponseError.js";

export class InvalidConfirmationTokenError extends CoverLetterResponseError {
  constructor() {
    super("InvalidConfirmationTokenError", "Confirmation token is invalid.");
  }
}

export class ExpiredConfirmationTokenError extends CoverLetterResponseError {
  constructor(expiresAt: string) {
    super("ExpiredConfirmationTokenError", "Confirmation token has expired.", { expiresAt });
  }
}

export class ConfirmationTokenAlreadyUsedError extends CoverLetterResponseError {
  constructor() {
    super("ConfirmationTokenAlreadyUsedError", "Confirmation token has already been used.");
  }
}

export class ConfirmationTokenPurposeMismatchError extends CoverLetterResponseError {
  constructor(expectedPurpose: string, actualPurpose: string) {
    super(
      "ConfirmationTokenPurposeMismatchError",
      "Confirmation token cannot be used for this action.",
      { expectedPurpose, actualPurpose }
    );
  }
}

export class CoverLetterValidationError extends CoverLetterResponseError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("CoverLetterValidationError", message, details);
  }
}

export class VacancyIdMissingError extends CoverLetterResponseError {
  constructor(url: string) {
    super("VacancyIdMissingError", "Vacancy ID could not be determined.", { url });
  }
}

export class RequiredCoverLetterNotDetectedError extends CoverLetterResponseError {
  constructor(vacancyId: string, detectedValue: boolean | null) {
    super(
      "RequiredCoverLetterNotDetectedError",
      "The vacancy is not confirmed to require a cover letter.",
      { vacancyId, detectedValue }
    );
  }
}

export class VacancyChangedError extends CoverLetterResponseError {
  constructor(expectedVacancyId: string, actualVacancyId: string | null) {
    super("VacancyChangedError", "The opened vacancy does not match the confirmed vacancy.", {
      expectedVacancyId,
      actualVacancyId
    });
  }
}

export class AlreadyAppliedError extends CoverLetterResponseError {
  constructor(vacancyId: string) {
    super("AlreadyAppliedError", "The user has already applied to this vacancy.", { vacancyId });
  }
}

export class ResponseButtonNotFoundError extends CoverLetterResponseError {
  constructor(vacancyId: string) {
    super("ResponseButtonNotFoundError", "The vacancy response button was not found.", {
      vacancyId
    });
  }
}

export class RequiredCoverLetterFormNotDetectedError extends CoverLetterResponseError {
  constructor(vacancyId: string) {
    super(
      "RequiredCoverLetterFormNotDetectedError",
      "The required cover letter form was not detected after opening the response UI.",
      { vacancyId }
    );
  }
}

export class CoverLetterValueMismatchError extends CoverLetterResponseError {
  constructor(vacancyId: string) {
    super(
      "CoverLetterValueMismatchError",
      "The cover letter field value does not match the confirmed draft.",
      { vacancyId }
    );
  }
}

export class ResponseSubmitNotEnabledError extends CoverLetterResponseError {
  constructor(vacancyId: string) {
    super("ResponseSubmitNotEnabledError", "The response submit button is not enabled.", {
      vacancyId
    });
  }
}

export class SubmissionOutcomeUnknownError extends CoverLetterResponseError {
  constructor(vacancyId: string, cause?: unknown) {
    super(
      "SubmissionOutcomeUnknownError",
      "The response may have been submitted, but hh.ru did not show a known success marker.",
      { vacancyId }
    );
    this.cause = cause;
  }
}
