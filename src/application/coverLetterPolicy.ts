import type { VacancyDetails } from "../hh/vacancyDetails.js";
import {
  CoverLetterValidationError,
  VacancyIdMissingError
} from "./requiredCoverLetterResponseErrors.js";

export const ABSOLUTE_COVER_LETTER_MAX_LENGTH = 10_000;

export function normalizeCoverLetter(coverLetter: string): string {
  const normalized = coverLetter.trim();

  if (normalized.length === 0) {
    throw new CoverLetterValidationError("Cover letter must not be empty.");
  }

  assertCoverLetterLength(normalized, ABSOLUTE_COVER_LETTER_MAX_LENGTH);
  return normalized;
}

export function resolveCoverLetterMaxLength(vacancy: VacancyDetails): number {
  return Math.min(
    vacancy.coverLetterMaxLength ?? ABSOLUTE_COVER_LETTER_MAX_LENGTH,
    ABSOLUTE_COVER_LETTER_MAX_LENGTH
  );
}

export function assertCoverLetterLength(coverLetter: string, maxLength: number): void {
  if (coverLetter.length > maxLength) {
    throw new CoverLetterValidationError("Cover letter exceeds the allowed length limit.", {
      actualLength: coverLetter.length,
      maxLength
    });
  }
}

export function requireVacancyId(vacancy: VacancyDetails): string {
  if (!vacancy.vacancyId) {
    throw new VacancyIdMissingError(vacancy.url);
  }

  return vacancy.vacancyId;
}
