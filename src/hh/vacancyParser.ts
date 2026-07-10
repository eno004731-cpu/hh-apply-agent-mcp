import type { Page } from "playwright";

import { hhVacancyParseSelectors } from "./selectors.js";
import type { VacancyDetails } from "./vacancyDetails.js";
import {
  extractFirstMatch,
  parseCityFromAddress,
  parseVacancyMetaDescription
} from "./vacancyMetadataParser.js";
import { VacancyParseError } from "./vacancyParseError.js";
import { parseVacancyResponseRequirements } from "./vacancyResponseRequirementsParser.js";

export async function parse(page: Page): Promise<VacancyDetails> {
  return parseHhVacancyDetails(page);
}

async function parseHhVacancyDetails(page: Page): Promise<VacancyDetails> {
  const url = page.url();
  const selectors = hhVacancyParseSelectors;
  const html = await page.content();
  const responseRequirements = parseVacancyResponseRequirements(html);
  const responseUrl = await getAbsoluteHref(page, selectors.responseLinkTop);
  const companyHref = await getAbsoluteHref(
    page,
    `a${selectors.companyName}, ${selectors.companyName} a`
  );

  const parsed = {
    address:
      (await getText(page, selectors.address)) ?? (await getText(page, selectors.rawAddress)),
    companyName: await getText(page, selectors.companyName),
    descriptionText: (await getText(page, selectors.description)) ?? "",
    employment: await getText(page, selectors.employment),
    experience: await getText(page, selectors.experience),
    metro: await getText(page, selectors.metro),
    responseUrl,
    schedule: await getText(page, selectors.schedule),
    skills: await getTexts(page, [selectors.skill]),
    title: (await getText(page, selectors.title)) ?? "",
    workFormat: await getText(page, selectors.workFormat),
    workingHours: await getText(page, selectors.workingHours),
    benefits: await getTexts(page, [
      '[data-qa="vacancy-benefits"]',
      '[data-qa="vacancy-benefits-item"]',
      '[data-qa="vacancy-compensation-list"] li'
    ]),
    city: await getFirstText(page, [
      '[data-qa="vacancy-view-location"]',
      '[data-qa="vacancy-view-raw-address"]'
    ]),
    companyHref,
    employerIdFromHtml:
      html.match(/employerId=(\d+)/)?.[1] ??
      html.match(/"employerId":(\d+)/)?.[1] ??
      html.match(/\/employer\/(\d+)/)?.[1] ??
      null,
    metaDescription:
      (await getMetaContent(page, 'meta[property="og:description"]')) ??
      (await getMetaContent(page, 'meta[name="description"]')),
    metaImage: await getMetaContent(page, 'meta[property="og:image"]'),
    publishedAt: await getFirstText(page, [
      '[data-qa="vacancy-creation-time"]',
      '[data-qa="vacancy-view-published-date"]'
    ]),
    salary: await getFirstText(page, [
      '[data-qa="vacancy-salary-compensation-type-net"]',
      '[data-qa="vacancy-salary"]'
    ]),
    rawText: (await getInnerText(page, "body")) ?? ""
  };

  const metaDetails = parseVacancyMetaDescription(parsed.metaDescription);
  const title = requireParsedText(parsed.title, "title", url);

  return {
    url,
    vacancyId:
      extractFirstMatch(url, /\/vacancy\/(\d+)/) ??
      extractFirstMatch(parsed.metaImage, /\/vacancy\/(\d+)\.png/),
    employerId:
      extractFirstMatch(parsed.companyHref, /\/employer\/(\d+)/) ?? parsed.employerIdFromHtml,
    title,
    companyName: parsed.companyName,
    salary: metaDetails.salary ?? parsed.salary,
    experience: metaDetails.experience ?? parsed.experience,
    employment: metaDetails.employment ?? parsed.employment,
    schedule: parsed.schedule,
    workingHours: parsed.workingHours,
    workFormat: parsed.workFormat,
    city: metaDetails.city ?? parsed.city ?? parseCityFromAddress(parsed.address),
    address: parsed.address,
    metro: parsed.metro,
    descriptionText: parsed.descriptionText,
    skills: parsed.skills,
    benefits: parsed.benefits,
    publishedAt: metaDetails.publishedAt ?? parsed.publishedAt,
    responseUrl: parsed.responseUrl,
    responseLetterRequired: responseRequirements.responseLetterRequired,
    coverLetterMaxLength: responseRequirements.coverLetterMaxLength,
    rawText: parsed.rawText
  };
}

function requireParsedText(value: string | null, fieldName: string, url: string): string {
  if (value && value.length > 0) {
    return value;
  }

  throw new VacancyParseError(`Required vacancy field is missing: ${fieldName}`, { url });
}

async function getText(page: Page, selector: string): Promise<string | null> {
  const locator = page.locator(selector);

  if ((await locator.count()) === 0) {
    return null;
  }

  const text = await locator.first().textContent({ timeout: 1_000 });
  return normalizeText(text);
}

async function getInnerText(page: Page, selector: string): Promise<string | null> {
  const locator = page.locator(selector);

  if ((await locator.count()) === 0) {
    return null;
  }

  const text = await locator.first().innerText({ timeout: 1_000 });
  return normalizeText(text);
}

async function getMetaContent(page: Page, selector: string): Promise<string | null> {
  const locator = page.locator(selector);

  if ((await locator.count()) === 0) {
    return null;
  }

  const content = await locator.first().getAttribute("content", { timeout: 1_000 });
  return normalizeText(content);
}

async function getFirstText(page: Page, selectors: string[]): Promise<string | null> {
  for (const selector of selectors) {
    const text = await getText(page, selector);

    if (text) {
      return text;
    }
  }

  return null;
}

async function getTexts(page: Page, selectors: string[]): Promise<string[]> {
  const texts = new Set<string>();

  for (const selector of selectors) {
    const locator = page.locator(selector);
    const count = await locator.count();

    for (let index = 0; index < count; index += 1) {
      const text = normalizeText(await locator.nth(index).textContent({ timeout: 1_000 }));

      if (text) {
        texts.add(text);
      }
    }
  }

  return [...texts];
}

async function getAbsoluteHref(page: Page, selector: string): Promise<string | null> {
  const locator = page.locator(selector);

  if ((await locator.count()) === 0) {
    return null;
  }

  const href = normalizeText(await locator.first().getAttribute("href", { timeout: 1_000 }));

  if (!href) {
    return null;
  }

  return new URL(href, page.url()).toString();
}

function normalizeText(value: string | null): string | null {
  const normalized = value?.trim();
  return normalized && normalized.length > 0 ? normalized : null;
}
