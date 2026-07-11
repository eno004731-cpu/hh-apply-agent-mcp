import type { Page } from "playwright";
import { describe, expect, it, vi } from "vitest";

import { InMemoryConfirmationTokenStore } from "../src/application/confirmationTokenStore.js";
import {
  prepareRequiredCoverLetterResponseWithDependencies,
  submitRequiredCoverLetterResponseWithDependencies,
  type RequiredCoverLetterResponseDependencies
} from "../src/application/requiredCoverLetterResponseFlow.js";
import {
  AlreadyAppliedError,
  ConfirmationTokenAlreadyUsedError,
  InvalidConfirmationTokenError,
  RequiredCoverLetterFormNotDetectedError,
  RequiredCoverLetterNotDetectedError,
  VacancyChangedError
} from "../src/application/requiredCoverLetterResponseErrors.js";
import type { VacancyDetails } from "../src/hh/vacancyDetails.js";

const vacancyUrl = "https://hh.ru/vacancy/134877921";
const confirmationToken = "11111111-1111-4111-8111-111111111111";
const coverLetter = "Первая строка.\n\nВторая строка.";
const page = {} as Page;

const vacancy: VacancyDetails = {
  url: vacancyUrl,
  vacancyId: "134877921",
  employerId: "12842526",
  title: "Senior Backend-программист",
  companyName: "ООО Пример",
  salary: "от 250 000 ₽",
  experience: "3–6 лет",
  employment: "полная",
  schedule: "5/2",
  workingHours: "8",
  workFormat: "удалённо",
  city: "Москва",
  address: null,
  metro: null,
  descriptionText: "Backend vacancy",
  skills: ["Java"],
  benefits: [],
  publishedAt: "10.07.2026",
  responseUrl: "https://hh.ru/applicant/vacancy_response?vacancyId=134877921",
  responseLetterRequired: true,
  coverLetterMaxLength: 10_000,
  rawText: "raw vacancy text"
};

function createDependencies(
  overrides: Partial<RequiredCoverLetterResponseDependencies> = {}
): RequiredCoverLetterResponseDependencies {
  const tokenStore = new InMemoryConfirmationTokenStore({
    now: () => Date.UTC(2026, 6, 10, 8, 0, 0),
    generateToken: () => confirmationToken
  });

  return {
    inspectVacancy: vi.fn(async () => ({
      isAuthenticated: true,
      isVacancyPage: true,
      vacancy
    })),
    inspectVacancyPage: vi.fn(async () => ({
      page,
      isAuthenticated: true,
      isVacancyPage: true,
      vacancy
    })),
    tokenStore,
    executeResponse: vi.fn(async () => ({ status: "dry_run_completed" as const })),
    dryRun: true,
    ...overrides
  };
}

async function prepare(dependencies: RequiredCoverLetterResponseDependencies) {
  return prepareRequiredCoverLetterResponseWithDependencies(
    { url: vacancyUrl, coverLetter },
    dependencies
  );
}

describe("required cover letter response flow", () => {
  it("prepares a preview and token without opening the response form", async () => {
    const dependencies = createDependencies();

    await expect(prepare(dependencies)).resolves.toMatchObject({
      confirmationToken,
      expiresAt: "2026-07-10T08:10:00.000Z",
      preview: {
        vacancyId: "134877921",
        url: vacancyUrl,
        title: "Senior Backend-программист",
        companyName: "ООО Пример",
        coverLetter,
        responseLetterRequired: true,
        coverLetterMaxLength: 10_000
      }
    });

    expect(dependencies.inspectVacancy).toHaveBeenCalledWith(vacancyUrl);
    expect(dependencies.inspectVacancyPage).not.toHaveBeenCalled();
    expect(dependencies.executeResponse).not.toHaveBeenCalled();
  });

  it("rejects a vacancy that is not confirmed to require a cover letter", async () => {
    const dependencies = createDependencies({
      inspectVacancy: vi.fn(async () => ({
        isAuthenticated: true,
        isVacancyPage: true,
        vacancy: { ...vacancy, responseLetterRequired: null }
      }))
    });

    await expect(prepare(dependencies)).rejects.toBeInstanceOf(RequiredCoverLetterNotDetectedError);
    expect(dependencies.executeResponse).not.toHaveBeenCalled();
  });

  it("fills the exact confirmed letter in dry-run mode without submitting", async () => {
    const dependencies = createDependencies();
    const prepared = await prepare(dependencies);

    await expect(
      submitRequiredCoverLetterResponseWithDependencies(prepared.confirmationToken, dependencies)
    ).resolves.toEqual({
      status: "dry_run_completed",
      vacancyId: "134877921",
      filled: true,
      submitted: false
    });

    expect(dependencies.executeResponse).toHaveBeenCalledOnce();
    expect(dependencies.executeResponse).toHaveBeenCalledWith(page, coverLetter, {
      vacancyId: "134877921",
      dryRun: true
    });
  });

  it("returns a submitted result with the detected success marker", async () => {
    const dependencies = createDependencies({
      dryRun: false,
      executeResponse: vi.fn(async () => ({
        status: "submitted" as const,
        successMarker: "resume_delivered" as const
      }))
    });
    const prepared = await prepare(dependencies);

    await expect(
      submitRequiredCoverLetterResponseWithDependencies(prepared.confirmationToken, dependencies)
    ).resolves.toEqual({
      status: "submitted",
      vacancyId: "134877921",
      submitted: true,
      successMarker: "resume_delivered"
    });

    expect(dependencies.executeResponse).toHaveBeenCalledOnce();
  });

  it("rejects invalid and already-used confirmation tokens", async () => {
    const dependencies = createDependencies();

    await expect(
      submitRequiredCoverLetterResponseWithDependencies(
        "99999999-9999-4999-8999-999999999999",
        dependencies
      )
    ).rejects.toBeInstanceOf(InvalidConfirmationTokenError);

    const prepared = await prepare(dependencies);
    await submitRequiredCoverLetterResponseWithDependencies(
      prepared.confirmationToken,
      dependencies
    );

    await expect(
      submitRequiredCoverLetterResponseWithDependencies(prepared.confirmationToken, dependencies)
    ).rejects.toBeInstanceOf(ConfirmationTokenAlreadyUsedError);
  });

  it("stops if the vacancy changes after confirmation", async () => {
    const dependencies = createDependencies({
      inspectVacancyPage: vi.fn(async () => ({
        page,
        isAuthenticated: true,
        isVacancyPage: true,
        vacancy: { ...vacancy, vacancyId: "999" }
      }))
    });
    const prepared = await prepare(dependencies);

    await expect(
      submitRequiredCoverLetterResponseWithDependencies(prepared.confirmationToken, dependencies)
    ).rejects.toBeInstanceOf(VacancyChangedError);
    expect(dependencies.executeResponse).not.toHaveBeenCalled();
  });

  it.each([
    new AlreadyAppliedError("134877921"),
    new RequiredCoverLetterFormNotDetectedError("134877921")
  ])("propagates the browser safety error %s", async (browserError) => {
    const dependencies = createDependencies({
      executeResponse: vi.fn(async () => {
        throw browserError;
      })
    });
    const prepared = await prepare(dependencies);

    await expect(
      submitRequiredCoverLetterResponseWithDependencies(prepared.confirmationToken, dependencies)
    ).rejects.toBe(browserError);
  });
});
