import { describe, expect, it } from "vitest";

import { parseVacancyResponseRequirements } from "../src/hh/vacancyResponseRequirementsParser.js";

describe("vacancy response requirements parser", () => {
  it("extracts required cover letter settings from raw JSON", () => {
    expect(
      parseVacancyResponseRequirements(
        '"letterMaxLength":10000,"shortVacancy":{"@responseLetterRequired":true}'
      )
    ).toEqual({
      responseLetterRequired: true,
      coverLetterMaxLength: 10_000
    });
  });

  it("distinguishes an optional cover letter", () => {
    expect(
      parseVacancyResponseRequirements('"shortVacancy":{"@responseLetterRequired":false}')
    ).toEqual({
      responseLetterRequired: false,
      coverLetterMaxLength: null
    });
  });

  it("extracts settings from HTML-encoded hydration data", () => {
    expect(
      parseVacancyResponseRequirements(
        "&#34;letterMaxLength&#34;:7500,&#34;@responseLetterRequired&#34;:true"
      )
    ).toEqual({
      responseLetterRequired: true,
      coverLetterMaxLength: 7_500
    });
  });

  it("returns nulls when response settings are absent", () => {
    expect(parseVacancyResponseRequirements("<html></html>")).toEqual({
      responseLetterRequired: null,
      coverLetterMaxLength: null
    });
  });
});
