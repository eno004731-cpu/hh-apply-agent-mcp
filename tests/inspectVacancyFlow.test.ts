import type { Page } from "playwright";
import { describe, expect, it, vi } from "vitest";

import { inspectVacancyWithDependencies } from "../src/application/inspectVacancyFlow.js";
import {
  HhSessionRequiredError,
  VacancyPageNotDetectedError
} from "../src/application/inspectVacancyErrors.js";
import type { VacancyDetails } from "../src/hh/vacancyDetails.js";

const allowedUrl = "https://hh.ru/vacancy/135029864";

const vacancy: VacancyDetails = {
  url: allowedUrl,
  vacancyId: "135029864",
  employerId: "80",
  title: "Java Developer",
  companyName: "Example Company",
  salary: null,
  experience: "3-6 лет",
  employment: "полная",
  schedule: "5/2",
  workingHours: "8",
  workFormat: "удалённо",
  city: "Москва",
  address: null,
  metro: null,
  descriptionText: "Java backend vacancy",
  skills: ["Java", "Spring"],
  benefits: [],
  publishedAt: "09.07.2026",
  responseUrl: `${allowedUrl}/response`,
  responseLetterRequired: true,
  coverLetterMaxLength: 10_000,
  rawText: "raw vacancy text"
};

function createPage(url = allowedUrl): Page {
  return {
    url: () => url
  } as Page;
}

function createDependencies(overrides = {}) {
  return {
    assertAllowedUrl: vi.fn((url: string) => {
      const parsedUrl = new URL(url);

      if (parsedUrl.hostname !== "hh.ru") {
        throw new Error(`Domain is not allowlisted: ${parsedUrl.hostname}`);
      }

      return parsedUrl;
    }),
    createTab: vi.fn(async () => createPage()),
    checkHhSession: vi.fn(async () => true),
    checkVacancyPage: vi.fn(async () => true),
    parseVacancy: vi.fn(async () => vacancy),
    ...overrides
  };
}

describe("inspectVacancy", () => {
  it("returns vacancy inspection result for authenticated vacancy page", async () => {
    const dependencies = createDependencies();

    await expect(inspectVacancyWithDependencies(allowedUrl, dependencies)).resolves.toEqual({
      isAuthenticated: true,
      isVacancyPage: true,
      vacancy
    });

    expect(dependencies.assertAllowedUrl).toHaveBeenCalledWith(allowedUrl);
    expect(dependencies.createTab).toHaveBeenCalledWith(allowedUrl);
    expect(dependencies.checkHhSession).toHaveBeenCalledOnce();
    expect(dependencies.checkVacancyPage).toHaveBeenCalledOnce();
    expect(dependencies.parseVacancy).toHaveBeenCalledOnce();
  });

  it("throws when hh.ru session is missing", async () => {
    const dependencies = createDependencies({
      checkHhSession: vi.fn(async () => false)
    });

    await expect(inspectVacancyWithDependencies(allowedUrl, dependencies)).rejects.toBeInstanceOf(
      HhSessionRequiredError
    );

    expect(dependencies.checkVacancyPage).not.toHaveBeenCalled();
    expect(dependencies.parseVacancy).not.toHaveBeenCalled();
  });

  it("throws when opened page is not a vacancy page", async () => {
    const dependencies = createDependencies({
      checkVacancyPage: vi.fn(async () => false)
    });

    await expect(inspectVacancyWithDependencies(allowedUrl, dependencies)).rejects.toBeInstanceOf(
      VacancyPageNotDetectedError
    );

    expect(dependencies.parseVacancy).not.toHaveBeenCalled();
  });

  it("rejects disallowed input URL before opening a tab", async () => {
    const dependencies = createDependencies();

    await expect(
      inspectVacancyWithDependencies("https://evil.com/vacancy/1", dependencies)
    ).rejects.toThrow("Domain is not allowlisted");

    expect(dependencies.createTab).not.toHaveBeenCalled();
  });

  it("rejects disallowed final URL after opening a tab", async () => {
    const dependencies = createDependencies({
      createTab: vi.fn(async () => createPage("https://evil.com/vacancy/1"))
    });

    await expect(inspectVacancyWithDependencies(allowedUrl, dependencies)).rejects.toThrow(
      "Domain is not allowlisted"
    );

    expect(dependencies.createTab).toHaveBeenCalledWith(allowedUrl);
    expect(dependencies.checkHhSession).not.toHaveBeenCalled();
    expect(dependencies.parseVacancy).not.toHaveBeenCalled();
  });
});
