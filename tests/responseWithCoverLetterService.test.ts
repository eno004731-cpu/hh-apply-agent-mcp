import type { Locator, Page } from "playwright";
import { describe, expect, it, vi } from "vitest";

import { ResponseUiNotRecognizedError } from "../src/application/responseWithCoverLetterErrors.js";
import { executeResponseWithCoverLetter } from "../src/hh/responseWithCoverLetterService.js";
import {
  hhAttachCoverLetterSelectors,
  hhEmployerQuestionSelectors,
  hhRequiredCoverLetterSelectors,
  hhVacancySelectors
} from "../src/hh/selectors.js";

const vacancyId = "135051372";
const coverLetter = "Одобренное письмо";

type Scenario = "questions" | "initial_form" | "attach" | "bot" | "unknown" | "stale_applied";

type FakeBrowser = {
  page: Page;
  responseClick: ReturnType<typeof vi.fn>;
  responseSubmitClick: ReturnType<typeof vi.fn>;
  attachOpenClick: ReturnType<typeof vi.fn>;
  attachSubmitClick: ReturnType<typeof vi.fn>;
  responseFill: ReturnType<typeof vi.fn>;
  attachFill: ReturnType<typeof vi.fn>;
};

function createFakeBrowser(
  scenario: Scenario,
  options: { attachmentOutcomeUnknown?: boolean } = {}
): FakeBrowser {
  let responseClicked = false;
  let responseSubmitted = false;
  let attachOpened = false;
  let attachmentSent = false;
  let responseValue = "";
  let attachValue = "";

  const responseClick = vi.fn(async () => {
    responseClicked = true;
  });
  const responseSubmitClick = vi.fn(async (clickOptions?: { trial?: boolean }) => {
    if (!clickOptions?.trial) {
      responseSubmitted = true;
    }
  });
  const attachOpenClick = vi.fn(async () => {
    attachOpened = true;
  });
  const attachSubmitClick = vi.fn(async (clickOptions?: { trial?: boolean }) => {
    if (!clickOptions?.trial && !options.attachmentOutcomeUnknown) {
      attachmentSent = true;
    }
  });
  const responseFill = vi.fn(async (value: string) => {
    responseValue = value;
  });
  const attachFill = vi.fn(async (value: string) => {
    attachValue = value;
  });

  const responseButton = visibleLocator(() => !responseClicked, { click: responseClick });
  const attachButton = visibleLocator(
    () => scenario === "attach" && responseClicked && !attachOpened,
    { click: attachOpenClick }
  );
  const responseField = visibleLocator(
    () => scenario === "initial_form" && responseClicked && !responseSubmitted,
    {
      fill: responseFill,
      inputValue: vi.fn(async () => responseValue)
    }
  );
  const responseSubmit = visibleLocator(
    () => scenario === "initial_form" && responseClicked && !responseSubmitted,
    { click: responseSubmitClick }
  );
  const attachField = visibleLocator(() => attachOpened && !attachmentSent, {
    fill: attachFill,
    inputValue: vi.fn(async () => attachValue)
  });
  const attachSubmit = visibleLocator(() => attachOpened && !attachmentSent, {
    click: attachSubmitClick
  });
  const questionField = visibleLocator(() => scenario === "questions" && responseClicked, {
    getAttribute: vi.fn(async (name: string) => {
      if (name === "name") return "task_987_text";
      if (name === "required") return "";
      return null;
    }),
    evaluate: vi.fn(async () => "TEXTAREA")
  });
  const questionText = {
    textContent: vi.fn(async () => "Расскажите про REST API")
  };
  const questionBody = visibleLocator(() => scenario === "questions" && responseClicked, {
    locator: vi.fn((selector: string) => {
      if (selector === hhEmployerQuestionSelectors.question) {
        return locatorCollection([questionText]);
      }

      if (selector === hhEmployerQuestionSelectors.answerField) {
        return locatorCollection([questionField]);
      }

      return locatorCollection([]);
    })
  });
  const responseDialog = visibleLocator(
    () => scenario === "initial_form" && responseClicked && !responseSubmitted,
    {
      locator: vi.fn((selector: string) => {
        if (selector === hhRequiredCoverLetterSelectors.field) {
          return locatorCollection([responseField]);
        }

        if (selector === hhRequiredCoverLetterSelectors.submit) {
          return locatorCollection([responseSubmit]);
        }

        return locatorCollection([]);
      })
    }
  );
  const attachDialog = visibleLocator(() => attachOpened && !attachmentSent, {
    locator: vi.fn((selector: string) => {
      if (selector === hhAttachCoverLetterSelectors.field) {
        return locatorCollection([attachField]);
      }

      if (selector === hhAttachCoverLetterSelectors.submit) {
        return locatorCollection([attachSubmit]);
      }

      return locatorCollection([]);
    })
  });

  const page = {
    locator: vi.fn((selector: string) => {
      if (selector === hhVacancySelectors.vacancyResponseLinkTop) {
        return locatorCollection([responseButton]);
      }

      if (selector === hhEmployerQuestionSelectors.body) {
        return locatorCollection([questionBody]);
      }

      if (selector === hhRequiredCoverLetterSelectors.dialog) {
        return locatorCollection([responseDialog, attachDialog]);
      }

      if (selector === hhAttachCoverLetterSelectors.openButton) {
        return locatorCollection([attachButton]);
      }

      if (selector === hhRequiredCoverLetterSelectors.viewTopic) {
        return locatorCollection([]);
      }

      return locatorCollection([]);
    }),
    getByText: vi.fn((text: string) => {
      const marker = visibleLocator(() => {
        if (text === "Резюме доставлено") {
          return (
            scenario === "stale_applied" ||
            responseSubmitted ||
            ((scenario === "attach" || scenario === "bot") && responseClicked)
          );
        }

        if (
          text === "Сопроводительное письмо отправлено" ||
          text === "Вы приложили к отклику сопроводительное письмо"
        ) {
          return attachmentSent;
        }

        return false;
      });

      return locatorCollection([marker]);
    }),
    waitForTimeout: vi.fn(async () => undefined)
  } as unknown as Page;

  return {
    page,
    responseClick,
    responseSubmitClick,
    attachOpenClick,
    attachSubmitClick,
    responseFill,
    attachFill
  };
}

function visibleLocator(
  isVisible: () => boolean,
  methods: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    isVisible: vi.fn(async () => isVisible()),
    ...methods
  };
}

function locatorCollection(items: unknown[]): Locator {
  return {
    count: vi.fn(async () => items.length),
    nth: vi.fn((index: number) => items[index]),
    first: vi.fn(() => items[0])
  } as unknown as Locator;
}

function options(executionMode: "full" | "start_only" = "full") {
  return {
    vacancyId,
    executionMode,
    dryRun: false,
    classificationTimeoutMs: 0,
    attachWindowMs: 0,
    successTimeoutMs: 0
  } as const;
}

describe("response with cover letter browser service", () => {
  it("does not click a stale response button when the resume is already delivered", async () => {
    const browser = createFakeBrowser("stale_applied");

    await expect(
      executeResponseWithCoverLetter(browser.page, coverLetter, options())
    ).resolves.toEqual({ status: "already_applied" });

    expect(browser.responseClick).not.toHaveBeenCalled();
  });

  it("does not click the response button in dry-run mode", async () => {
    const browser = createFakeBrowser("unknown");

    await expect(
      executeResponseWithCoverLetter(browser.page, coverLetter, {
        ...options(),
        dryRun: true
      })
    ).resolves.toEqual({ status: "dry_run_completed" });

    expect(browser.responseClick).not.toHaveBeenCalled();
  });

  it("stops on employer questions without filling or submitting", async () => {
    const browser = createFakeBrowser("questions");

    await expect(
      executeResponseWithCoverLetter(browser.page, coverLetter, options())
    ).resolves.toEqual({
      status: "questions_detected",
      questions: [
        {
          id: "987",
          text: "Расскажите про REST API",
          type: "textarea",
          required: true
        }
      ]
    });

    expect(browser.responseClick).toHaveBeenCalledOnce();
    expect(browser.responseSubmitClick).not.toHaveBeenCalled();
    expect(browser.attachSubmitClick).not.toHaveBeenCalled();
  });

  it("submits an optional letter through the initial response dialog once", async () => {
    const browser = createFakeBrowser("initial_form");

    await expect(
      executeResponseWithCoverLetter(browser.page, coverLetter, options())
    ).resolves.toEqual({
      status: "response_submitted_with_letter",
      method: "initial_form"
    });

    expect(browser.responseFill).toHaveBeenCalledWith(coverLetter);
    expect(browser.responseSubmitClick).toHaveBeenCalledTimes(2);
    expect(browser.responseSubmitClick).toHaveBeenNthCalledWith(1, {
      trial: true,
      timeout: 10_000
    });
    expect(browser.responseSubmitClick).toHaveBeenNthCalledWith(2, { timeout: 10_000 });
    expect(browser.responseClick).toHaveBeenCalledOnce();
  });

  it("gives the immediate attachment action priority over the delivered marker", async () => {
    const browser = createFakeBrowser("attach");

    await expect(
      executeResponseWithCoverLetter(browser.page, coverLetter, options())
    ).resolves.toEqual({
      status: "response_submitted_with_letter",
      method: "post_response"
    });

    expect(browser.responseClick).toHaveBeenCalledOnce();
    expect(browser.attachOpenClick).toHaveBeenCalledOnce();
    expect(browser.attachFill).toHaveBeenCalledWith(coverLetter);
    expect(browser.attachSubmitClick).toHaveBeenCalledTimes(2);
  });

  it("returns partial success when the bot removes the attachment action", async () => {
    const browser = createFakeBrowser("bot");

    await expect(
      executeResponseWithCoverLetter(browser.page, coverLetter, options())
    ).resolves.toEqual({ status: "resume_submitted_letter_unavailable" });

    expect(browser.responseClick).toHaveBeenCalledOnce();
    expect(browser.attachOpenClick).not.toHaveBeenCalled();
  });

  it("returns an unknown letter outcome without retrying irreversible actions", async () => {
    const browser = createFakeBrowser("attach", { attachmentOutcomeUnknown: true });

    await expect(
      executeResponseWithCoverLetter(browser.page, coverLetter, options())
    ).resolves.toEqual({ status: "resume_submitted_letter_outcome_unknown" });

    expect(browser.responseClick).toHaveBeenCalledOnce();
    expect(browser.attachSubmitClick).toHaveBeenCalledTimes(2);
  });

  it("supports explicit start-only mode without sending the letter", async () => {
    const browser = createFakeBrowser("initial_form");

    await expect(
      executeResponseWithCoverLetter(browser.page, coverLetter, options("start_only"))
    ).resolves.toEqual({ status: "response_form_opened" });

    expect(browser.responseClick).toHaveBeenCalledOnce();
    expect(browser.responseSubmitClick).not.toHaveBeenCalled();
  });

  it("does not retry the response click when the resulting UI is unknown", async () => {
    const browser = createFakeBrowser("unknown");

    await expect(
      executeResponseWithCoverLetter(browser.page, coverLetter, options())
    ).rejects.toBeInstanceOf(ResponseUiNotRecognizedError);

    expect(browser.responseClick).toHaveBeenCalledOnce();
  });
});
