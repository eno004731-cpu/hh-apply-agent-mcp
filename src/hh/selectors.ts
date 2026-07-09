export const hhVacancySelectors = {
  vacancyTitle: '[data-qa="vacancy-title"]',
  vacancyResponseLinkTop: '[data-qa="vacancy-response-link-top"]',
  attachCoverLetterButton: '[data-qa="responded-success-attach-cover-letter"]',
  attachCoverLetterButtonText: '[data-qa="responded-success-attach-cover-letter-text"]'
} as const;

export const hhNavigationSelectors = {
  profileAndResumesButton: '[data-qa="profileAndResumes-button"]',
  vacancyResponsesButton: '[data-qa="vacancyResponses-button"]'
} as const;

export const hhSelectors = {
  ...hhVacancySelectors,
  ...hhNavigationSelectors
} as const;

export const hhVacancyParseSelectors = {
  title: '[data-qa="vacancy-title"]',
  companyName: '[data-qa="vacancy-company-name"]',
  experience: '[data-qa="vacancy-experience"]',
  employment: '[data-qa="common-employment-text"]',
  schedule: '[data-qa="work-schedule-by-days-text"]',
  workingHours: '[data-qa="working-hours-text"]',
  workFormat: '[data-qa="work-formats-text"]',
  description: '[data-qa="vacancy-description"]',
  skill: '[data-qa="skills-element"]',
  address: '[data-qa="vacancy-address-with-map"]',
  rawAddress: '[data-qa="vacancy-view-raw-address"]',
  metro: '[data-qa="address-metro-station-name"]',
  responseLinkTop: '[data-qa="vacancy-response-link-top"]'
} as const;
