import { CoverLetterResponseError } from "./coverLetterResponseError.js";

export class ResponseLetterRequirementUnknownError extends CoverLetterResponseError {
  constructor(vacancyId: string) {
    super(
      "ResponseLetterRequirementUnknownError",
      "The vacancy cover letter requirement could not be determined.",
      { vacancyId }
    );
  }
}

export class ResponseUiNotRecognizedError extends CoverLetterResponseError {
  constructor(vacancyId: string) {
    super(
      "ResponseUiNotRecognizedError",
      "hh.ru did not show a recognized response state after the response button was clicked.",
      { vacancyId }
    );
  }
}

export class ResponseWithCoverLetterFormNotDetectedError extends CoverLetterResponseError {
  constructor(vacancyId: string) {
    super(
      "ResponseWithCoverLetterFormNotDetectedError",
      "The response dialog was visible, but its cover letter form was not detected.",
      { vacancyId }
    );
  }
}

export class ResponseFlowNotApplicableError extends CoverLetterResponseError {
  constructor(vacancyId: string, responseLetterRequired: boolean | null) {
    super(
      "ResponseFlowNotApplicableError",
      "The confirmed optional-letter flow is no longer applicable to this vacancy.",
      { vacancyId, responseLetterRequired }
    );
  }
}
