import { describe, expect, it } from "vitest";

import {
  extractFirstMatch,
  parseCityFromAddress,
  parseVacancyMetaDescription
} from "../src/hh/vacancyMetadataParser.js";

describe("vacancy metadata parser", () => {
  it("extracts vacancy metadata from hh.ru description meta", () => {
    const details = parseVacancyMetaDescription(
      "Вакансия Разработчик Java в компании Банк ДОМ.РФ IT. Зарплата: не указана. Москва. Требуемый опыт: более 6 лет. Занятость: полная. Дата публикации: 08.07.2026."
    );

    expect(details).toEqual({
      salary: "не указана",
      city: "Москва",
      experience: "более 6 лет",
      employment: "полная",
      publishedAt: "08.07.2026"
    });
  });

  it("does not require a trailing space after salary sentence", () => {
    const details = parseVacancyMetaDescription("Зарплата: от 200 000 ₽.");

    expect(details.salary).toBe("от 200 000 ₽");
  });

  it("returns nulls for missing meta description", () => {
    expect(parseVacancyMetaDescription(null)).toEqual({
      salary: null,
      city: null,
      experience: null,
      employment: null,
      publishedAt: null
    });
  });

  it("extracts first regex group and trims it", () => {
    expect(extractFirstMatch("vacancyId=135029864", /vacancyId=(\d+)/)).toBe("135029864");
  });

  it("parses city from address prefix", () => {
    expect(parseCityFromAddress("Москва, улица Пушкина, 1")).toBe("Москва");
  });
});
