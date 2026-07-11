export type VacancyResponseRequirements = {
  responseLetterRequired: boolean | null;
  coverLetterMaxLength: number | null;
};

export function parseVacancyResponseRequirements(html: string): VacancyResponseRequirements {
  const normalizedHtml = html.replace(/&(?:quot|#34|#x22);/gi, '"');
  const responseLetterRequiredMatch = normalizedHtml.match(
    /"@responseLetterRequired"\s*:\s*(true|false)/
  );
  const coverLetterMaxLengthMatch = normalizedHtml.match(/"letterMaxLength"\s*:\s*(\d+)/);

  return {
    responseLetterRequired: responseLetterRequiredMatch
      ? responseLetterRequiredMatch[1] === "true"
      : null,
    coverLetterMaxLength: parsePositiveInteger(coverLetterMaxLengthMatch?.[1])
  };
}

function parsePositiveInteger(value: string | undefined): number | null {
  if (!value) {
    return null;
  }

  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}
