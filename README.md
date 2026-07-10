# hh-apply-agent-mcp

Локальный MCP-агент с открытым исходным кодом для безопасной автоматизации откликов на вакансии hh.ru через Chrome-сессию пользователя.

Проект не является официальным продуктом hh.ru. Это локальная прослойка для личной автоматизации: Codex вызывает MCP tools, MCP-сервер управляет Chrome через Playwright/CDP, а пользователь подтверждает опасные действия.

## Что делает MVP

- Открывает ссылку вакансии в Chrome с текущей пользовательской сессией.
- Проверяет, что пользователь авторизован на hh.ru.
- Парсит вакансию.
- Помогает подготовить сопроводительное письмо.
- Находит вопросы работодателя.
- Заполняет ответы и письмо только после подтверждения пользователя.
- Не отправляет отклик без явного подтверждения.

## Архитектура

```mermaid
flowchart LR
    User["Пользователь"] --> Codex["Codex"]
    Codex --> MCP["Local MCP server"]
    MCP --> Playwright["Playwright connectOverCDP"]
    Playwright --> Chrome["Chrome с hh.ru-сессией"]
```

## Стек

| Компонент            | Выбор                                 |
| -------------------- | ------------------------------------- |
| Язык                 | TypeScript                            |
| Runtime              | Node.js 20+                           |
| MCP                  | `@modelcontextprotocol/sdk`           |
| Управление браузером | Playwright + Chrome DevTools Protocol |
| Валидация            | Zod                                   |
| Логирование          | pino                                  |
| Тесты                | Vitest                                |

## Локальный запуск

```bash
npm install
cp .env.example .env
npm run typecheck
npm test
```

Для MVP Chrome нужно запустить с локальным CDP-портом. Это даёт Playwright возможность подключиться к уже существующему профилю Chrome, где есть ваша hh.ru-сессия.

### macOS

```bash
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome \
  --remote-debugging-address=127.0.0.1 \
  --remote-debugging-port=9222 \
  --user-data-dir="$HOME/Library/Application Support/Google/Chrome"
```

### Linux

```bash
google-chrome \
  --remote-debugging-address=127.0.0.1 \
  --remote-debugging-port=9222 \
  --user-data-dir="$HOME/.config/google-chrome"
```

Если команда `google-chrome` недоступна, проверьте имя бинарника:

```bash
which google-chrome chromium chromium-browser
```

### Windows PowerShell

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" `
  --remote-debugging-address=127.0.0.1 `
  --remote-debugging-port=9222 `
  --user-data-dir="$env:LOCALAPPDATA\Google\Chrome\User Data"
```

Если Chrome установлен в 32-bit путь:

```powershell
& "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe" `
  --remote-debugging-address=127.0.0.1 `
  --remote-debugging-port=9222 `
  --user-data-dir="$env:LOCALAPPDATA\Google\Chrome\User Data"
```

Важно: CDP-доступ к Chrome очень мощный. Не открывайте debug-port на внешний интерфейс. Для MVP используйте только `127.0.0.1`.

## Переменные окружения

```env
NODE_ENV=development
LOG_LEVEL=info
CDP_URL=http://127.0.0.1:9222
ALLOWED_DOMAINS=hh.ru,ramenskoe.hh.ru
DRY_RUN=true
REQUIRE_CONFIRMATION=true
APPLICATION_STORE_PATH=storage/applications.json
```

## Модель безопасности

MVP намеренно ограничивает автоматизацию:

- только домены из allowlist;
- без хранения логинов, паролей, cookies и токенов;
- без автоматического входа в аккаунт;
- по умолчанию включён dry-run;
- без отправки отклика без явного подтверждения пользователя;
- остановка на неизвестных вопросах или недостающих данных кандидата.

## Реализованные MCP tools

| Tool                                     | Ответственность                                                                  |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| `health_check`                           | Вернуть конфигурацию локального MCP-агента                                       |
| `inspect_vacancy`                        | Открыть allowlisted hh.ru URL, проверить сессию, проверить страницу и распарсить |
| `prepare_required_cover_letter_response` | Проверить обязательность письма и создать одноразовый токен подтверждения        |
| `submit_required_cover_letter_response`  | Заполнить одобренное письмо и выполнить один submit, если выключен dry-run       |
| `prepare_attach_cover_letter`            | Проверить возможность добавить письмо к уже отправленному отклику                |
| `submit_attach_cover_letter`             | Добавить одобренное письмо к существующему отклику по одноразовому токену        |

`inspect_vacancy` пишет локальные диагностические логи в stderr. Это важно для MCP stdio: stdout должен оставаться чистым JSON-RPC транспортом.

Flow обязательного письма всегда состоит из двух вызовов. Токен действует 10 минут,
привязан к вакансии и точному тексту письма и используется только один раз.
При `DRY_RUN=true` второй tool открывает и заполняет форму, но не нажимает финальную
кнопку. MCP-сервер не сохраняет письмо на диск и не пишет письмо или токен в логи.

Для отклика, который уже доставлен без письма, используется отдельная пара
`prepare_attach_cover_letter` -> `submit_attach_cover_letter`. Токены двух flow
имеют разное назначение и не могут использоваться взаимозаменяемо. Если письмо
уже приложено, tool возвращает идемпотентный статус `already_attached`.

## Планируемые MCP tools

| Tool                    | Ответственность                                |
| ----------------------- | ---------------------------------------------- |
| `parse_resume_context`  | Извлечь контекст резюме кандидата              |
| `extract_questions`     | Найти вопросы работодателя                     |
| `fill_question_answers` | Заполнить ответы в видимые поля                |
| `submit_response`       | Поддержать остальные варианты отклика          |
| `screenshot`            | Вернуть текущее состояние браузера для отладки |

## Разработка

Перед изменениями читайте `PROJECT_CONTEXT.md`. Это рабочая память проекта, её нужно обновлять после важных решений.

Проект также используется как учебная TypeScript-практика. Поэтому крупные фичи лучше делать маленькими шагами: сначала объяснить интерфейсы и границы модулей, затем реализовать один слой, проверить тестами и только потом двигаться дальше.
