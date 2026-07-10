import type { Locator, Page } from "playwright";
import { describe, expect, it, vi } from "vitest";

import {
  AlreadyAppliedError,
  RequiredCoverLetterFormNotDetectedError
} from "../src/application/requiredCoverLetterResponseErrors.js";
import { executeRequiredCoverLetterResponse } from "../src/hh/requiredCoverLetterResponseService.js";
import { hhRequiredCoverLetterSelectors, hhVacancySelectors } from "../src/hh/selectors.js";

const vacancyId = "134877921";
const coverLetter = "Одобренное письмо";

type FakeBrowser = {
  page: Page;
  responseClick: ReturnType<typeof vi.fn>;
  submitClick: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
};

function createFakeBrowser(
  options: {
    responseButtonVisible?: boolean;
    deliveredVisible?: boolean;
    formDetected?: boolean;
  } = {}
): FakeBrowser {
  const responseClick = vi.fn(async () => undefined);
  const submitClick = vi.fn(async () => undefined);
  const fill = vi.fn(async () => undefined);
  const responseButton = {
    isVisible: vi.fn(async () => options.responseButtonVisible ?? true),
    click: responseClick
  };
  const field = {
    waitFor: vi.fn(async () => undefined),
    fill,
    inputValue: vi.fn(async () => coverLetter)
  };
  const submit = {
    click: submitClick
  };
  const dialog = {
    waitFor: vi.fn(async () => {
      if (options.formDetected === false) {
        throw new Error("dialog not found");
      }
    }),
    locator: vi.fn((selector: string) => {
      if (selector === hhRequiredCoverLetterSelectors.field) {
        return locatorCollection([field]);
      }

      if (selector === hhRequiredCoverLetterSelectors.submit) {
        return locatorCollection([submit]);
      }

      return locatorCollection([]);
    })
  };
  const delivered = {
    isVisible: vi.fn(async () => options.deliveredVisible ?? false)
  };

  const page = {
    locator: vi.fn((selector: string) => {
      if (selector === hhVacancySelectors.vacancyResponseLinkTop) {
        return locatorCollection(options.responseButtonVisible === false ? [] : [responseButton]);
      }

      if (selector === hhRequiredCoverLetterSelectors.dialog) {
        return locatorCollection([dialog]);
      }

      if (selector === hhRequiredCoverLetterSelectors.viewTopic) {
        return locatorCollection([]);
      }

      return locatorCollection([]);
    }),
    getByText: vi.fn(() => locatorCollection([delivered])),
    waitForTimeout: vi.fn(async () => undefined)
  } as unknown as Page;

  return { page, responseClick, submitClick, fill };
}

function locatorCollection(items: unknown[]): Locator {
  return {
    count: vi.fn(async () => items.length),
    nth: vi.fn((index: number) => items[index]),
    first: vi.fn(() => items[0])
  } as unknown as Locator;
}

describe("required cover letter browser service", () => {
  it("fills the field but performs only a trial click in dry-run mode", async () => {
    const browser = createFakeBrowser();

    await expect(
      executeRequiredCoverLetterResponse(browser.page, coverLetter, {
        vacancyId,
        dryRun: true
      })
    ).resolves.toEqual({ status: "dry_run_completed" });

    expect(browser.responseClick).toHaveBeenCalledOnce();
    expect(browser.fill).toHaveBeenCalledWith(coverLetter);
    expect(browser.submitClick).toHaveBeenCalledOnce();
    expect(browser.submitClick).toHaveBeenCalledWith({ trial: true, timeout: 10_000 });
  });

  it("performs one real submit after the trial click", async () => {
    const browser = createFakeBrowser({ deliveredVisible: true });

    await expect(
      executeRequiredCoverLetterResponse(browser.page, coverLetter, {
        vacancyId,
        dryRun: false
      })
    ).resolves.toEqual({
      status: "submitted",
      successMarker: "resume_delivered"
    });

    expect(browser.submitClick).toHaveBeenCalledTimes(2);
    expect(browser.submitClick).toHaveBeenNthCalledWith(1, {
      trial: true,
      timeout: 10_000
    });
    expect(browser.submitClick).toHaveBeenNthCalledWith(2, { timeout: 10_000 });
  });

  it("does not open a response form when the vacancy is already applied", async () => {
    const browser = createFakeBrowser({
      responseButtonVisible: false,
      deliveredVisible: true
    });

    await expect(
      executeRequiredCoverLetterResponse(browser.page, coverLetter, {
        vacancyId,
        dryRun: false
      })
    ).rejects.toBeInstanceOf(AlreadyAppliedError);

    expect(browser.responseClick).not.toHaveBeenCalled();
    expect(browser.submitClick).not.toHaveBeenCalled();
  });

  it("stops without submit when the required form is not detected", async () => {
    const browser = createFakeBrowser({ formDetected: false });

    await expect(
      executeRequiredCoverLetterResponse(browser.page, coverLetter, {
        vacancyId,
        dryRun: false
      })
    ).rejects.toBeInstanceOf(RequiredCoverLetterFormNotDetectedError);

    expect(browser.responseClick).toHaveBeenCalledOnce();
    expect(browser.submitClick).not.toHaveBeenCalled();
  });
});
