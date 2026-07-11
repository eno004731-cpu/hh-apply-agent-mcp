export class HhSessionRequiredError extends Error {
  constructor(readonly url: string) {
    super(`Authenticated hh.ru applicant session is required: ${url}`);
    this.name = "HhSessionRequiredError";
  }
}

export class VacancyPageNotDetectedError extends Error {
  constructor(readonly url: string) {
    super(`Vacancy page was not detected: ${url}`);
    this.name = "VacancyPageNotDetectedError";
  }
}
