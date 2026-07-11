import { describe, expect, it } from "vitest";

import { parseEmployerQuestionDescriptors } from "../src/hh/employerQuestionParser.js";

describe("employer question parser", () => {
  it("parses dynamic ids and supported field types", () => {
    expect(
      parseEmployerQuestionDescriptors([
        {
          name: "task_987654_text",
          text: "  Расскажите  про REST API  ",
          tagName: "TEXTAREA",
          required: true
        },
        {
          name: "task_salary_expectation_text",
          text: "Желаемая зарплата",
          tagName: "input",
          required: false
        }
      ])
    ).toEqual([
      {
        id: "987654",
        text: "Расскажите про REST API",
        type: "textarea",
        required: true
      },
      {
        id: "salary_expectation",
        text: "Желаемая зарплата",
        type: "input",
        required: false
      }
    ]);
  });

  it("keeps an unknown field type and drops malformed descriptors", () => {
    expect(
      parseEmployerQuestionDescriptors([
        {
          name: "task_42_text",
          text: "Выберите вариант",
          tagName: "select",
          required: true
        },
        { name: "unexpected", text: "Ignored", tagName: "textarea", required: false },
        { name: "task_43_text", text: "  ", tagName: "textarea", required: false }
      ])
    ).toEqual([
      {
        id: "42",
        text: "Выберите вариант",
        type: "unknown",
        required: true
      }
    ]);
  });
});
