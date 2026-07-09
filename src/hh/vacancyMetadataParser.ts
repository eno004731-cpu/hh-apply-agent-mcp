export type VacancyMetaDetails = {
  salary: string | null;
  city: string | null;
  experience: string | null;
  employment: string | null;
  publishedAt: string | null;
};

export function parseVacancyMetaDescription(description: string | null): VacancyMetaDetails {
  if (!description) {
    return emptyVacancyMetaDetails();
  }

  return {
    salary: extractFirstMatch(description, /Зарплата:\s*([^.]*)/),
    city: extractFirstMatch(description, /Зарплата:\s*[^.]*\.\s*([^.]*)\.\s*Требуемый опыт:/),
    experience: extractFirstMatch(description, /Требуемый опыт:\s*([^.]*)/),
    employment: extractFirstMatch(description, /Занятость:\s*([^.]*)/),
    publishedAt: extractFirstMatch(description, /Дата публикации:\s*(\d{2}\.\d{2}\.\d{4})/)
  };
}

export function extractFirstMatch(value: string | null, pattern: RegExp): string | null {
  const match = value?.match(pattern)?.[1]?.trim();
  return match && match.length > 0 ? match : null;
}

export function parseCityFromAddress(address: string | null): string | null {
  if (!address) {
    return null;
  }

  const city = address.split(",")[0]?.trim();
  return city && city.length > 0 ? city : null;
}

function emptyVacancyMetaDetails(): VacancyMetaDetails {
  return {
    salary: null,
    city: null,
    experience: null,
    employment: null,
    publishedAt: null
  };
}
