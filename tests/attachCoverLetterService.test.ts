import type { Locator, Page } from "playwright";
import { describe, expect, it, vi } from "vitest";

import {
  AttachCoverLetterFormNotDetectedError,
  AttachCoverLetterUnavailableError,
  CoverLetterAttachmentOutcomeUnknownError
} from "../src/application/attachCoverLetterErrors.js";
import {
  executeAttachCoverLetter,
  inspectAttachCoverLetterState
} from "../src/hh/attachCoverLetterService.js";
import { hhAttachCoverLetterSelectors } from "../src/hh/selectors.js";

const vacancyId = "134794609";
const coverLetter = "Одобренное письмо";

type FakeBrowser = {
  page: Page;
  openClick: ReturnType<typeof vi.fn>;
  submitClick: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
};

function createFakeBrowser(
  options: {
    attachmentAvailable?: boolean;
    alreadyAttached?: boolean;
    dialogAvailable?: boolean;
  } = {}
): FakeBrowser {
  const openClick = vi.fn(async () => undefined);
  const submitClick = vi.fn(async () => undefined);
  const fill = vi.fn(async () => undefined);
  const openButton = {
    isVisible: vi.fn(async () => options.attachmentAvailable ?? true),
    click: openClick
  };
  const field = {
    isVisible: vi.fn(async () => true),
    fill,
    inputValue: vi.fn(async () => coverLetter)
  };
  const submit = {
    isVisible: vi.fn(async () => true),
    click: submitClick
  };
  const dialog = {
    isVisible: vi.fn(async () => true),
    locator: vi.fn((selector: string) => {
      if (selector === hhAttachCoverLetterSelectors.field) {
        return locatorCollection([field]);
      }

      if (selector === hhAttachCoverLetterSelectors.submit) {
        return locatorCollection([submit]);
      }

      return locatorCollection([]);
    })
  };
  const successMarker = {
    isVisible: vi.fn(async () => options.alreadyAttached ?? false)
  };

  const page = {
    locator: vi.fn((selector: string) => {
      if (selector === hhAttachCoverLetterSelectors.openButton) {
        return locatorCollection(options.attachmentAvailable === false ? [] : [openButton]);
      }

      if (selector === hhAttachCoverLetterSelectors.dialog) {
        return locatorCollection(options.dialogAvailable === false ? [] : [dialog]);
      }

      return locatorCollection([]);
    }),
    getByText: vi.fn(() => locatorCollection([successMarker])),
    waitForTimeout: vi.fn(async () => undefined)
  } as unknown as Page;

  return { page, openClick, submitClick, fill };
}

function locatorCollection(items: unknown[]): Locator {
  return {
    count: vi.fn(async () => items.length),
    nth: vi.fn((index: number) => items[index]),
    first: vi.fn(() => items[0])
  } as unknown as Locator;
}

describe("attach cover letter browser service", () => {
  it("detects available, already attached, and unavailable states", async () => {
    await expect(inspectAttachCoverLetterState(createFakeBrowser().page, 0)).resolves.toBe(
      "available"
    );
    await expect(
      inspectAttachCoverLetterState(
        createFakeBrowser({ attachmentAvailable: false, alreadyAttached: true }).page,
        0
      )
    ).resolves.toBe("already_attached");
    await expect(
      inspectAttachCoverLetterState(
        createFakeBrowser({ attachmentAvailable: false, alreadyAttached: false }).page,
        0
      )
    ).resolves.toBe("unavailable");
  });

  it("waits for an asynchronously appearing attachment action", async () => {
    const browser = createFakeBrowser();
    const openButton = browser.page.locator(hhAttachCoverLetterSelectors.openButton).first();
    vi.mocked(openButton.isVisible).mockResolvedValueOnce(false).mockResolvedValueOnce(true);

    await expect(inspectAttachCoverLetterState(browser.page, 1_000, 1)).resolves.toBe("available");
    expect(browser.page.waitForTimeout).toHaveBeenCalledWith(1);
  });

  it("fills only the dialog field and performs a trial click in dry-run mode", async () => {
    const browser = createFakeBrowser();

    await expect(
      executeAttachCoverLetter(browser.page, coverLetter, {
        vacancyId,
        dryRun: true
      })
    ).resolves.toEqual({ status: "dry_run_completed" });

    expect(browser.openClick).toHaveBeenCalledOnce();
    expect(browser.fill).toHaveBeenCalledWith(coverLetter);
    expect(browser.submitClick).toHaveBeenCalledOnce();
    expect(browser.submitClick).toHaveBeenCalledWith({ trial: true, timeout: 10_000 });
  });

  it("performs exactly one real send after the trial click", async () => {
    const browser = createFakeBrowser({ alreadyAttached: true });

    await expect(
      executeAttachCoverLetter(browser.page, coverLetter, {
        vacancyId,
        dryRun: false
      })
    ).resolves.toEqual({ status: "letter_attached" });

    expect(browser.submitClick).toHaveBeenCalledTimes(2);
    expect(browser.submitClick).toHaveBeenNthCalledWith(1, {
      trial: true,
      timeout: 10_000
    });
    expect(browser.submitClick).toHaveBeenNthCalledWith(2, { timeout: 10_000 });
  });

  it("returns already_attached without clicks", async () => {
    const browser = createFakeBrowser({
      attachmentAvailable: false,
      alreadyAttached: true
    });

    await expect(
      executeAttachCoverLetter(browser.page, coverLetter, {
        vacancyId,
        dryRun: false
      })
    ).resolves.toEqual({ status: "already_attached" });

    expect(browser.openClick).not.toHaveBeenCalled();
    expect(browser.submitClick).not.toHaveBeenCalled();
  });

  it("rejects unavailable and unknown form states without submit", async () => {
    const unavailable = createFakeBrowser({ attachmentAvailable: false });

    await expect(
      executeAttachCoverLetter(unavailable.page, coverLetter, {
        vacancyId,
        dryRun: false,
        stateTimeoutMs: 0
      })
    ).rejects.toBeInstanceOf(AttachCoverLetterUnavailableError);

    const missingDialog = createFakeBrowser({ dialogAvailable: false });

    await expect(
      executeAttachCoverLetter(missingDialog.page, coverLetter, {
        vacancyId,
        dryRun: false,
        formTimeoutMs: 0
      })
    ).rejects.toBeInstanceOf(AttachCoverLetterFormNotDetectedError);
    expect(missingDialog.submitClick).not.toHaveBeenCalled();
  });

  it("returns an unknown-outcome error when no success marker appears", async () => {
    const browser = createFakeBrowser({ alreadyAttached: false });

    await expect(
      executeAttachCoverLetter(browser.page, coverLetter, {
        vacancyId,
        dryRun: false,
        successTimeoutMs: 0
      })
    ).rejects.toBeInstanceOf(CoverLetterAttachmentOutcomeUnknownError);

    expect(browser.submitClick).toHaveBeenCalledTimes(2);
  });
});
