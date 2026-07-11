import type { Page } from "playwright";

import { assertAllowedUrl } from "../browser/urlPolicy.js";
import { checkHhSession, checkVacancyPage } from "../hh/sessionService.js";
import { createTab } from "../hh/tabService.js";
import type { VacancyDetails } from "../hh/vacancyDetails.js";
import { parse as parseVacancy } from "../hh/vacancyParser.js";
import { HhSessionRequiredError, VacancyPageNotDetectedError } from "./inspectVacancyErrors.js";

export type InspectVacancyResult = {
  isAuthenticated: boolean;
  isVacancyPage: boolean;
  vacancy: VacancyDetails;
};

export type InspectVacancyPageResult = InspectVacancyResult & {
  page: Page;
};

export type InspectVacancyDependencies = {
  assertAllowedUrl: (url: string) => URL;
  createTab: (url: string) => Promise<Page>;
  checkHhSession: (page: Page) => Promise<boolean>;
  checkVacancyPage: (page: Page) => Promise<boolean>;
  parseVacancy: (page: Page) => Promise<VacancyDetails>;
};

const defaultDependencies: InspectVacancyDependencies = {
  assertAllowedUrl,
  createTab,
  checkHhSession,
  checkVacancyPage,
  parseVacancy
};

export async function inspectVacancy(url: string): Promise<InspectVacancyResult> {
  return inspectVacancyWithDependencies(url, defaultDependencies);
}

export async function inspectVacancyPage(url: string): Promise<InspectVacancyPageResult> {
  return inspectVacancyPageWithDependencies(url, defaultDependencies);
}

export async function inspectVacancyWithDependencies(
  url: string,
  dependencies: InspectVacancyDependencies
): Promise<InspectVacancyResult> {
  const result = await inspectVacancyPageWithDependencies(url, dependencies);

  return {
    isAuthenticated: result.isAuthenticated,
    isVacancyPage: result.isVacancyPage,
    vacancy: result.vacancy
  };
}

export async function inspectVacancyPageWithDependencies(
  url: string,
  dependencies: InspectVacancyDependencies
): Promise<InspectVacancyPageResult> {
  dependencies.assertAllowedUrl(url);

  const page = await dependencies.createTab(url);
  const finalUrl = page.url();

  dependencies.assertAllowedUrl(finalUrl);

  const isAuthenticated = await dependencies.checkHhSession(page);

  if (!isAuthenticated) {
    throw new HhSessionRequiredError(finalUrl);
  }

  const isVacancyPage = await dependencies.checkVacancyPage(page);

  if (!isVacancyPage) {
    throw new VacancyPageNotDetectedError(finalUrl);
  }

  const vacancy = await dependencies.parseVacancy(page);

  return {
    page,
    isAuthenticated,
    isVacancyPage,
    vacancy
  };
}
