import { CoverLetterResponseError } from "./coverLetterResponseError.js";

export class AttachCoverLetterUnavailableError extends CoverLetterResponseError {
  constructor(vacancyId: string) {
    super(
      "AttachCoverLetterUnavailableError",
      "The cover letter attachment action is not available for this vacancy response.",
      { vacancyId }
    );
  }
}

export class AttachCoverLetterFormNotDetectedError extends CoverLetterResponseError {
  constructor(vacancyId: string) {
    super(
      "AttachCoverLetterFormNotDetectedError",
      "The cover letter attachment form was not detected after opening the dialog.",
      { vacancyId }
    );
  }
}

export class AttachCoverLetterValueMismatchError extends CoverLetterResponseError {
  constructor(vacancyId: string) {
    super(
      "AttachCoverLetterValueMismatchError",
      "The attachment field value does not match the confirmed cover letter.",
      { vacancyId }
    );
  }
}

export class AttachCoverLetterSubmitNotEnabledError extends CoverLetterResponseError {
  constructor(vacancyId: string) {
    super(
      "AttachCoverLetterSubmitNotEnabledError",
      "The cover letter attachment submit button is not enabled.",
      { vacancyId }
    );
  }
}

export class CoverLetterAttachmentOutcomeUnknownError extends CoverLetterResponseError {
  constructor(vacancyId: string, cause?: unknown) {
    super(
      "CoverLetterAttachmentOutcomeUnknownError",
      "The cover letter may have been attached, but hh.ru did not show a known success marker.",
      { vacancyId }
    );
    this.cause = cause;
  }
}
