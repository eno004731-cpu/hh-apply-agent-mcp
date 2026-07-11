import pino from "pino";

import { config } from "../config/env.js";

export const logger = pino(
  {
    level: config.LOG_LEVEL,
    base: null,
    redact: {
      paths: [
        "cookie",
        "cookies",
        "authorization",
        "token",
        "*.token",
        "confirmationToken",
        "*.confirmationToken",
        "coverLetter",
        "*.coverLetter",
        "value",
        "*.value",
        "action.value",
        "text",
        "*.text",
        "action.text",
        "*.password"
      ],
      remove: true
    }
  },
  pino.destination({ dest: 2, sync: true })
);
