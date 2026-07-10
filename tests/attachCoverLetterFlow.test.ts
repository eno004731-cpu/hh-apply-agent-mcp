import type { Page } from "playwright";
import { describe, expect, it, vi } from "vitest";

import {
  prepareAttachCoverLetterWithDependencies,
  submitAttachCoverLetterWithDependencies,
  type AttachCoverLetterDependencies
} from "../src/application/attachCoverLetterFlow.js";
import { AttachCoverLetterUnavailableError } from "../src/application/attachCoverLetterErrors.js";
import { InMemoryConfirmationTokenStore } from "../src/application/confirmationTokenStore.js";
import { VacancyChangedError } from "../src/application/requiredCoverLetterResponseErrors.js";
import type { VacancyDetails } from "../src/hh/vacancyDetails.js";

const vacancyUrl = "https://hh.ru/vacancy/134794609";
const confirmationToken = "66666666-6666-4666-8666-666666666666";
const coverLetter = "Подтверждённое письмо для существующего отклика.";
const page = {} as Page;

const vacancy: VacancyDetails = {
  url: vacancyUrl,
  vacancyId: "134794609",
  employerId: "6591",
  title: "Java-разработчик",
  companyName: "Банк ПСБ",
  salary: null,
  experience: "3–6 лет",
  employment: "полная",
  schedule: "5/2",
  workingHours: "8",
  workFormat: "гибрид",
  city: "Москва",
  address: null,
  metro: null,
  descriptionText: "Java vacancy",
  skills: ["Java"],
  benefits: [],
  publishedAt: "10.07.2026",
  responseUrl: null,
  responseLetterRequired: false,
  coverLetterMaxLength: 10_000,
  rawText: "raw vacancy text"
};

function createDependencies(
  overrides: Partial<AttachCoverLetterDependencies> = {}
): AttachCoverLetterDependencies {
  return {
    inspectVacancyPage: vi.fn(async () => ({
      page,
      isAuthenticated: true,
      isVacancyPage: true,
      vacancy
    })),
    inspectState: vi.fn(async () => "available" as const),
    executeAttachment: vi.fn(async () => ({ status: "dry_run_completed" as const })),
    tokenStore: new InMemoryConfirmationTokenStore({
      now: () => Date.UTC(2026, 6, 10, 9, 0, 0),
      generateToken: () => confirmationToken
    }),
    dryRun: true,
    ...overrides
  };
}

async function prepare(dependencies: AttachCoverLetterDependencies) {
  return prepareAttachCoverLetterWithDependencies({ url: vacancyUrl, coverLetter }, dependencies);
}

describe("attach cover letter flow", () => {
  it("prepares a purpose-bound token without opening the attachment form", async () => {
    const dependencies = createDependencies();

    await expect(prepare(dependencies)).resolves.toMatchObject({
      status: "prepared",
      confirmationToken,
      expiresAt: "2026-07-10T09:10:00.000Z",
      preview: {
        vacancyId: "134794609",
        url: vacancyUrl,
        title: "Java-разработчик",
        companyName: "Банк ПСБ",
        coverLetter,
        coverLetterMaxLength: 10_000
      }
    });

    expect(dependencies.inspectState).toHaveBeenCalledWith(page);
    expect(dependencies.executeAttachment).not.toHaveBeenCalled();
  });

  it("returns an idempotent result without a token when the letter is already attached", async () => {
    const generateToken = vi.fn(() => confirmationToken);
    const dependencies = createDependencies({
      inspectState: vi.fn(async () => "already_attached" as const),
      tokenStore: new InMemoryConfirmationTokenStore({ generateToken })
    });

    await expect(prepare(dependencies)).resolves.toEqual({
      status: "already_attached",
      vacancyId: "134794609",
      url: vacancyUrl,
      title: "Java-разработчик",
      companyName: "Банк ПСБ"
    });

    expect(generateToken).not.toHaveBeenCalled();
    expect(dependencies.executeAttachment).not.toHaveBeenCalled();
  });

  it("rejects a vacancy without an attachment action", async () => {
    const dependencies = createDependencies({
      inspectState: vi.fn(async () => "unavailable" as const)
    });

    await expect(prepare(dependencies)).rejects.toBeInstanceOf(AttachCoverLetterUnavailableError);
  });

  it("passes the exact confirmed text to the browser in dry-run mode", async () => {
    const dependencies = createDependencies();
    const prepared = await prepare(dependencies);

    if (prepared.status !== "prepared") {
      throw new Error("Expected a prepared attachment.");
    }

    await expect(
      submitAttachCoverLetterWithDependencies(prepared.confirmationToken, dependencies)
    ).resolves.toEqual({
      status: "dry_run_completed",
      vacancyId: "134794609",
      filled: true,
      submitted: false
    });

    expect(dependencies.executeAttachment).toHaveBeenCalledWith(page, coverLetter, {
      vacancyId: "134794609",
      dryRun: true
    });
  });

  it("returns letter_attached after a successful real browser action", async () => {
    const dependencies = createDependencies({
      dryRun: false,
      executeAttachment: vi.fn(async () => ({ status: "letter_attached" as const }))
    });
    const prepared = await prepare(dependencies);

    if (prepared.status !== "prepared") {
      throw new Error("Expected a prepared attachment.");
    }

    await expect(
      submitAttachCoverLetterWithDependencies(prepared.confirmationToken, dependencies)
    ).resolves.toEqual({
      status: "letter_attached",
      vacancyId: "134794609",
      submitted: true
    });
  });

  it("returns already_attached if the state changes between prepare and submit", async () => {
    const inspectState = vi
      .fn()
      .mockResolvedValueOnce("available")
      .mockResolvedValueOnce("already_attached");
    const dependencies = createDependencies({ inspectState });
    const prepared = await prepare(dependencies);

    if (prepared.status !== "prepared") {
      throw new Error("Expected a prepared attachment.");
    }

    await expect(
      submitAttachCoverLetterWithDependencies(prepared.confirmationToken, dependencies)
    ).resolves.toEqual({
      status: "already_attached",
      vacancyId: "134794609",
      submitted: false
    });

    expect(dependencies.executeAttachment).not.toHaveBeenCalled();
  });

  it("stops if the vacancy changes after confirmation", async () => {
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
      throw new Error("Expected a prepared attachment.");
    }

    await expect(
      submitAttachCoverLetterWithDependencies(prepared.confirmationToken, dependencies)
    ).rejects.toBeInstanceOf(VacancyChangedError);
    expect(dependencies.executeAttachment).not.toHaveBeenCalled();
  });
});
