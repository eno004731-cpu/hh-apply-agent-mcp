import { Page } from "playwright";
import { VacancyDetails } from "./vacancyDetails.js";
import { hhVacancyParseSelectors } from "./selectors.js";

export async function parse(page: Page): Promise<VacancyDetails> {
  return parseHhVacancyDetails(page);
}

async function parseHhVacancyDetails(page: Page): Promise<VacancyDetails> {
  const url = page.url();
  const parsed = await page.evaluate((selectors) => {
    const getText = (selector: string): string | null => {
      const text = document.querySelector(selector)?.textContent?.trim();
      return text && text.length > 0 ? text : null;
    };

    const getMetaContent = (selector: string): string | null => {
      const content = document.querySelector<HTMLMetaElement>(selector)?.content?.trim();
      return content && content.length > 0 ? content : null;
    };

    const getFirstText = (selectorsList: string[]): string | null => {
      for (const selector of selectorsList) {
        const text = getText(selector);

        if (text) {
          return text;
        }
      }

      return null;
    };

    const getTexts = (selectorsList: string[]): string[] => {
      const texts = new Set<string>();

      for (const selector of selectorsList) {
        getTextsBySelector(selector).forEach((text) => texts.add(text));
      }

      return [...texts];
    };

    const getTextsBySelector = (selector: string): string[] => {
      return Array.from(document.querySelectorAll(selector))
        .map((element) => element.textContent?.trim())
        .filter((text): text is string => Boolean(text && text.length > 0));
    };

    const responseLink = document.querySelector<HTMLAnchorElement>(selectors.responseLinkTop);
    const responseUrl = responseLink?.href ?? responseLink?.getAttribute("href") ?? null;
    const companyLink = document.querySelector<HTMLAnchorElement>(
      `a${selectors.companyName}, ${selectors.companyName} a`
    );
    const html = document.documentElement.innerHTML;

    return {
      address: getText(selectors.address) ?? getText(selectors.rawAddress),
      companyName: getText(selectors.companyName),
      descriptionText: getText(selectors.description) ?? "",
      employment: getText(selectors.employment),
      experience: getText(selectors.experience),
      metro: getText(selectors.metro),
      responseUrl,
      schedule: getText(selectors.schedule),
      skills: getTextsBySelector(selectors.skill),
      title: getText(selectors.title) ?? "",
      workFormat: getText(selectors.workFormat),
      workingHours: getText(selectors.workingHours),
      benefits: getTexts([
        '[data-qa="vacancy-benefits"]',
        '[data-qa="vacancy-benefits-item"]',
        '[data-qa="vacancy-compensation-list"] li'
      ]),
      city: getFirstText([
        '[data-qa="vacancy-view-location"]',
        '[data-qa="vacancy-view-raw-address"]'
      ]),
      companyHref: companyLink?.href ?? companyLink?.getAttribute("href") ?? null,
      employerIdFromHtml:
        html.match(/employerId=(\d+)/)?.[1] ??
        html.match(/"employerId":(\d+)/)?.[1] ??
        html.match(/\/employer\/(\d+)/)?.[1] ??
        null,
      metaDescription:
        getMetaContent('meta[property="og:description"]') ??
        getMetaContent('meta[name="description"]'),
      metaImage: getMetaContent('meta[property="og:image"]'),
      publishedAt: getFirstText([
        '[data-qa="vacancy-creation-time"]',
        '[data-qa="vacancy-view-published-date"]'
      ]),
      salary: getFirstText([
        '[data-qa="vacancy-salary-compensation-type-net"]',
        '[data-qa="vacancy-salary"]'
      ]),
      rawText: document.body?.innerText?.trim() ?? ""
    };
  }, hhVacancyParseSelectors);

  const metaDetails = parseVacancyMetaDescription(parsed.metaDescription);

  return {
    url,
    vacancyId:
      extractFirstMatch(url, /\/vacancy\/(\d+)/) ??
      extractFirstMatch(parsed.metaImage, /\/vacancy\/(\d+)\.png/),
    employerId:
      extractFirstMatch(parsed.companyHref, /\/employer\/(\d+)/) ?? parsed.employerIdFromHtml,
    title: parsed.title,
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
    rawText: parsed.rawText
  };
}

function parseVacancyMetaDescription(description: string | null): {
  salary: string | null;
  city: string | null;
  experience: string | null;
  employment: string | null;
  publishedAt: string | null;
} {
  if (!description) {
    return {
      salary: null,
      city: null,
      experience: null,
      employment: null,
      publishedAt: null
    };
  }

  return {
    salary: extractFirstMatch(description, /Зарплата:\s*(.*?)\.\s/),
    city: extractFirstMatch(description, /Зарплата:\s*.*?\.\s*(.*?)\.\s*Требуемый опыт:/),
    experience: extractFirstMatch(description, /Требуемый опыт:\s*(.*?)\.\s/),
    employment: extractFirstMatch(description, /Занятость:\s*(.*?)\.\s/),
    publishedAt: extractFirstMatch(description, /Дата публикации:\s*(\d{2}\.\d{2}\.\d{4})/)
  };
}

function extractFirstMatch(value: string | null, pattern: RegExp): string | null {
  const match = value?.match(pattern)?.[1]?.trim();
  return match && match.length > 0 ? match : null;
}

function parseCityFromAddress(address: string | null): string | null {
  if (!address) {
    return null;
  }

  const city = address.split(",")[0]?.trim();
  return city && city.length > 0 ? city : null;
}
