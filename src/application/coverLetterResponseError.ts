export class CoverLetterResponseError extends Error {
  constructor(
    name: string,
    message: string,
    readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = name;
  }
}
