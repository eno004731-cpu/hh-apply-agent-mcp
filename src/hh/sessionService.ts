import type { Page, Locator } from "playwright";
import { hhNavigationSelectors, hhVacancySelectors } from "./selectors.js";

async function isVisible(locator: Locator, timeout = 3_000): Promise<boolean> {
  try {
    await locator.waitFor({
      state: "visible",
      timeout
    });

    return true;
  } catch {
    return false;
  }
}

export async function checkHhSession(page: Page): Promise<boolean> {
  const hasProfileAndResumesButton = await isVisible(
    page.locator(hhNavigationSelectors.profileAndResumesButton)
  );

  const hasVacancyResponsesButton = await isVisible(
    page.locator(hhNavigationSelectors.vacancyResponsesButton)
  );

  return hasProfileAndResumesButton || hasVacancyResponsesButton;
}

export async function checkVacancyPage(page: Page): Promise<boolean> {
  return isVisible(page.locator(hhVacancySelectors.vacancyTitle), 10_000);
}
