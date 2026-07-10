export class RequiredCoverLetterResponseError extends Error {
  constructor(
    name: string,
    message: string,
    readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = name;
  }
}

export class InvalidConfirmationTokenError extends RequiredCoverLetterResponseError {
  constructor() {
    super("InvalidConfirmationTokenError", "Confirmation token is invalid.");
  }
}

export class ExpiredConfirmationTokenError extends RequiredCoverLetterResponseError {
  constructor(expiresAt: string) {
    super("ExpiredConfirmationTokenError", "Confirmation token has expired.", { expiresAt });
  }
}

export class ConfirmationTokenAlreadyUsedError extends RequiredCoverLetterResponseError {
  constructor() {
    super("ConfirmationTokenAlreadyUsedError", "Confirmation token has already been used.");
  }
}

export class CoverLetterValidationError extends RequiredCoverLetterResponseError {
  constructor(message: string, details?: Record<string, unknown>) {
    super("CoverLetterValidationError", message, details);
  }
}

export class VacancyIdMissingError extends RequiredCoverLetterResponseError {
  constructor(url: string) {
    super("VacancyIdMissingError", "Vacancy ID could not be determined.", { url });
  }
}

export class RequiredCoverLetterNotDetectedError extends RequiredCoverLetterResponseError {
  constructor(vacancyId: string, detectedValue: boolean | null) {
    super(
      "RequiredCoverLetterNotDetectedError",
      "The vacancy is not confirmed to require a cover letter.",
      { vacancyId, detectedValue }
    );
  }
}

export class VacancyChangedError extends RequiredCoverLetterResponseError {
  constructor(expectedVacancyId: string, actualVacancyId: string | null) {
    super("VacancyChangedError", "The opened vacancy does not match the confirmed vacancy.", {
      expectedVacancyId,
      actualVacancyId
    });
  }
}

export class AlreadyAppliedError extends RequiredCoverLetterResponseError {
  constructor(vacancyId: string) {
    super("AlreadyAppliedError", "The user has already applied to this vacancy.", { vacancyId });
  }
}

export class ResponseButtonNotFoundError extends RequiredCoverLetterResponseError {
  constructor(vacancyId: string) {
    super("ResponseButtonNotFoundError", "The vacancy response button was not found.", {
      vacancyId
    });
  }
}

export class RequiredCoverLetterFormNotDetectedError extends RequiredCoverLetterResponseError {
  constructor(vacancyId: string) {
    super(
      "RequiredCoverLetterFormNotDetectedError",
      "The required cover letter form was not detected after opening the response UI.",
      { vacancyId }
    );
  }
}

export class CoverLetterValueMismatchError extends RequiredCoverLetterResponseError {
  constructor(vacancyId: string) {
    super(
      "CoverLetterValueMismatchError",
      "The cover letter field value does not match the confirmed draft.",
      { vacancyId }
    );
  }
}

export class ResponseSubmitNotEnabledError extends RequiredCoverLetterResponseError {
  constructor(vacancyId: string) {
    super("ResponseSubmitNotEnabledError", "The response submit button is not enabled.", {
      vacancyId
    });
  }
}

export class SubmissionOutcomeUnknownError extends RequiredCoverLetterResponseError {
  constructor(vacancyId: string, cause?: unknown) {
    super(
      "SubmissionOutcomeUnknownError",
      "The response may have been submitted, but hh.ru did not show a known success marker.",
      { vacancyId }
    );
    this.cause = cause;
  }
}
