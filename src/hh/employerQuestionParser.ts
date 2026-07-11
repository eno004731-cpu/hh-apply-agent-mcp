import type { Page } from "playwright";

import type {
  EmployerQuestion,
  EmployerQuestionDescriptor,
  EmployerQuestionFieldType
} from "./employerQuestion.js";
import { hhEmployerQuestionSelectors } from "./selectors.js";

const QUESTION_FIELD_NAME = /^task_(.+)_text$/;

export function parseEmployerQuestionDescriptors(
  descriptors: EmployerQuestionDescriptor[]
): EmployerQuestion[] {
  return descriptors.flatMap((descriptor) => {
    const id = extractQuestionId(descriptor.name);
    const text = normalizeText(descriptor.text);

    if (!id || !text) {
      return [];
    }

    return [
      {
        id,
        text,
        type: mapFieldType(descriptor.tagName),
        required: descriptor.required
      }
    ];
  });
}

export async function extractEmployerQuestions(page: Page): Promise<EmployerQuestion[]> {
  const bodies = page.locator(hhEmployerQuestionSelectors.body);
  const bodyCount = await bodies.count();
  const descriptors: EmployerQuestionDescriptor[] = [];

  for (let bodyIndex = 0; bodyIndex < bodyCount; bodyIndex += 1) {
    const body = bodies.nth(bodyIndex);
    const questionText = await body
      .locator(hhEmployerQuestionSelectors.question)
      .first()
      .textContent();
    const fields = body.locator(hhEmployerQuestionSelectors.answerField);
    const fieldCount = await fields.count();

    for (let fieldIndex = 0; fieldIndex < fieldCount; fieldIndex += 1) {
      const field = fields.nth(fieldIndex);

      descriptors.push({
        name: await field.getAttribute("name"),
        text: questionText,
        tagName: await field.evaluate((element) => element.tagName),
        required:
          (await field.getAttribute("required")) !== null ||
          (await field.getAttribute("aria-required")) === "true"
      });
    }
  }

  return parseEmployerQuestionDescriptors(descriptors);
}

function extractQuestionId(name: string | null): string | null {
  if (!name) {
    return null;
  }

  return QUESTION_FIELD_NAME.exec(name)?.[1] ?? null;
}

function normalizeText(value: string | null): string | null {
  const normalized = value?.replace(/\s+/g, " ").trim();
  return normalized ? normalized : null;
}

function mapFieldType(tagName: string | null): EmployerQuestionFieldType {
  switch (tagName?.toLowerCase()) {
    case "textarea":
      return "textarea";
    case "input":
      return "input";
    default:
      return "unknown";
  }
}
