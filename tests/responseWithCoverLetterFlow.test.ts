import type { Page } from "playwright";
import { describe, expect, it, vi } from "vitest";

import { InMemoryConfirmationTokenStore } from "../src/application/confirmationTokenStore.js";
import { VacancyChangedError } from "../src/application/requiredCoverLetterResponseErrors.js";
import {
  prepareResponseWithCoverLetterWithDependencies,
  submitResponseWithCoverLetterWithDependencies,
  type ResponseWithCoverLetterDependencies
} from "../src/application/responseWithCoverLetterFlow.js";
import type { VacancyDetails } from "../src/hh/vacancyDetails.js";

const vacancyUrl = "https://hh.ru/vacancy/135051372";
const coverLetter = "Подтверждённое сопроводительное письмо.";
const confirmationToken = "88888888-8888-4888-8888-888888888888";
const page = {} as Page;

const vacancy: VacancyDetails = {
  url: vacancyUrl,
  vacancyId: "135051372",
  employerId: "3529",
  title: "Middle Java разработчик",
  companyName: "Сбер. IT",
  salary: null,
  experience: "1–3 года",
  employment: "полная",
  schedule: "5/2",
  workingHours: "8",
  workFormat: "гибрид",
  city: "Москва",
  address: null,
  metro: null,
  descriptionText: "Java, Spring, PostgreSQL",
  skills: ["Java", "Spring"],
  benefits: [],
  publishedAt: "10.07.2026",
  responseUrl: null,
  responseLetterRequired: false,
  coverLetterMaxLength: 10_000,
  rawText: "raw"
};

function createDependencies(
  overrides: Partial<ResponseWithCoverLetterDependencies> = {}
): ResponseWithCoverLetterDependencies {
  return {
    inspectVacancyPage: vi.fn(async () => ({
      page,
      isAuthenticated: true,
      isVacancyPage: true,
      vacancy
    })),
    inspectStartState: vi.fn(async () => "available" as const),
    executeResponse: vi.fn(async () => ({ status: "dry_run_completed" as const })),
    tokenStore: new InMemoryConfirmationTokenStore({
      now: () => Date.UTC(2026, 6, 11, 8, 0, 0),
      generateToken: () => confirmationToken
    }),
    dryRun: true,
    ...overrides
  };
}

async function prepare(
  dependencies: ResponseWithCoverLetterDependencies,
  executionMode?: "full" | "start_only"
) {
  return prepareResponseWithCoverLetterWithDependencies(
    executionMode
      ? { url: vacancyUrl, coverLetter, executionMode }
      : { url: vacancyUrl, coverLetter },
    dependencies
  );
}

describe("response with cover letter application flow", () => {
  it("prepares a mode-bound token without executing browser actions", async () => {
    const dependencies = createDependencies();

    await expect(prepare(dependencies)).resolves.toMatchObject({
      status: "prepared",
      confirmationToken,
      expiresAt: "2026-07-11T08:10:00.000Z",
      preview: {
        vacancyId: "135051372",
        coverLetter,
        executionMode: "full"
      }
    });

    expect(dependencies.executeResponse).not.toHaveBeenCalled();
  });

  it("routes a required-letter vacancy to the existing required flow token", async () => {
    const dependencies = createDependencies({
      inspectVacancyPage: vi.fn(async () => ({
        page,
        isAuthenticated: true,
        isVacancyPage: true,
        vacancy: { ...vacancy, responseLetterRequired: true }
      }))
    });

    await expect(prepare(dependencies)).resolves.toMatchObject({
      status: "required_cover_letter",
      requiredResponse: {
        confirmationToken,
        preview: {
          vacancyId: "135051372",
          responseLetterRequired: true,
          coverLetter
        }
      }
    });

    expect(dependencies.inspectStartState).not.toHaveBeenCalled();
    expect(dependencies.executeResponse).not.toHaveBeenCalled();
  });

  it("keeps dry-run safe and passes the confirmed mode to the browser service", async () => {
    const dependencies = createDependencies();
    const prepared = await prepare(dependencies, "start_only");

    if (prepared.status !== "prepared") {
      throw new Error("Expected prepared result.");
    }

    await expect(
      submitResponseWithCoverLetterWithDependencies(prepared.confirmationToken, dependencies)
    ).resolves.toEqual({
      status: "dry_run_completed",
      vacancyId: "135051372",
      submitted: false
    });

    expect(dependencies.executeResponse).toHaveBeenCalledWith(page, coverLetter, {
      vacancyId: "135051372",
      executionMode: "start_only",
      dryRun: true
    });
  });

  it("maps a real start-only result without attempting a letter", async () => {
    const dependencies = createDependencies({
      dryRun: false,
      executeResponse: vi.fn(async () => ({ status: "resume_submitted" as const }))
    });
    const prepared = await prepare(dependencies, "start_only");

    if (prepared.status !== "prepared") {
      throw new Error("Expected prepared result.");
    }

    await expect(
      submitResponseWithCoverLetterWithDependencies(prepared.confirmationToken, dependencies)
    ).resolves.toEqual({
      status: "resume_submitted",
      vacancyId: "135051372",
      submitted: true
    });
  });

  it("returns employer questions without submitting answers", async () => {
    const dependencies = createDependencies({
      dryRun: false,
      executeResponse: vi.fn(async () => ({
        status: "questions_detected" as const,
        questions: [
          { id: "42", text: "Расскажите про REST API", type: "textarea" as const, required: true }
        ]
      }))
    });
    const prepared = await prepare(dependencies);

    if (prepared.status !== "prepared") {
      throw new Error("Expected prepared result.");
    }

    await expect(
      submitResponseWithCoverLetterWithDependencies(prepared.confirmationToken, dependencies)
    ).resolves.toMatchObject({
      status: "questions_detected",
      submitted: false,
      questions: [{ id: "42" }]
    });
  });

  it("blocks execution when the vacancy id changes after confirmation", async () => {
    const inspectVacancyPage = vi
      .fn()
      .mockResolvedValueOnce({
        page,
        isAuthenticated: true,
        isVacancyPage: true,
        vacancy
      })
      .mockResolvedValueOnce({
        page,
        isAuthenticated: true,
        isVacancyPage: true,
        vacancy: { ...vacancy, vacancyId: "999" }
      });
    const dependencies = createDependencies({ inspectVacancyPage });
    const prepared = await prepare(dependencies);

    if (prepared.status !== "prepared") {
      throw new Error("Expected prepared result.");
    }

    await expect(
      submitResponseWithCoverLetterWithDependencies(prepared.confirmationToken, dependencies)
    ).rejects.toBeInstanceOf(VacancyChangedError);
    expect(dependencies.executeResponse).not.toHaveBeenCalled();
  });
});
