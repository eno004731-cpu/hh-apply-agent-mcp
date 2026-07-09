export const responseStates = [
  "NEW",
  "SESSION_CHECKED",
  "VACANCY_PARSED",
  "DRAFT_READY",
  "USER_APPROVED",
  "RESPONSE_STARTED",
  "QUESTIONS_FILLED",
  "RESUME_SENT",
  "LETTER_ATTACHED",
  "DONE",
  "FAILED",
  "CANCELLED"
] as const;

export type ResponseState = (typeof responseStates)[number];

const allowedTransitions: Record<ResponseState, ResponseState[]> = {
  NEW: ["SESSION_CHECKED", "FAILED", "CANCELLED"],
  SESSION_CHECKED: ["VACANCY_PARSED", "FAILED", "CANCELLED"],
  VACANCY_PARSED: ["DRAFT_READY", "FAILED", "CANCELLED"],
  DRAFT_READY: ["USER_APPROVED", "CANCELLED", "FAILED"],
  USER_APPROVED: ["RESPONSE_STARTED", "FAILED", "CANCELLED"],
  RESPONSE_STARTED: ["QUESTIONS_FILLED", "RESUME_SENT", "FAILED", "CANCELLED"],
  QUESTIONS_FILLED: ["RESUME_SENT", "FAILED", "CANCELLED"],
  RESUME_SENT: ["LETTER_ATTACHED", "DONE", "FAILED"],
  LETTER_ATTACHED: ["DONE", "FAILED"],
  DONE: [],
  FAILED: [],
  CANCELLED: []
};

export function canTransition(from: ResponseState, to: ResponseState): boolean {
  return allowedTransitions[from].includes(to);
}

export function assertTransition(from: ResponseState, to: ResponseState): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid response state transition: ${from} -> ${to}`);
  }
}
