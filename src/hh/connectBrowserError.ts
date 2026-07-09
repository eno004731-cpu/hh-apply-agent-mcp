export class ConnectBrowserError extends Error {
  constructor(url: string, cause?: Error) {
    super(
      `Не удалось подключиться к Chrome через CDP: ${url}. ` +
        `Проверь, что Chrome запущен с --remote-debugging-port=9222.`,
      { cause }
    );
    this.name = "ConnectBrowserError";
    this.cause = cause;
  }
}
