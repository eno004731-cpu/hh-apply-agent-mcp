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

export const hhRequiredCoverLetterSelectors = {
  dialog: '[role="dialog"]',
  field: '[data-qa="vacancy-response-popup-form-letter-input"]',
  submit: '[data-qa="vacancy-response-submit-popup"]',
  close: '[data-qa="response-popup-close"]',
  viewTopic: '[data-qa="vacancy-response-link-view-topic"]'
} as const;

export const hhAttachCoverLetterSelectors = {
  openButton: '[data-qa="responded-success-attach-cover-letter"]',
  dialog: '[role="dialog"]',
  field: 'textarea[name="text"]',
  submit: '[data-qa="vacancy-response-letter-submit"]'
} as const;

export const hhEmployerQuestionSelectors = {
  body: '[data-qa="task-body"]',
  question: '[data-qa="task-question"]',
  answerField: '[name^="task_"][name$="_text"]'
} as const;

export const hhSelectors = {
  ...hhVacancySelectors,
  ...hhNavigationSelectors,
  ...hhRequiredCoverLetterSelectors,
  ...hhAttachCoverLetterSelectors,
  ...hhEmployerQuestionSelectors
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
