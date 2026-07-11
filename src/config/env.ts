import "dotenv/config";

import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal"]).default("info"),
  CDP_URL: z.string().url().default("http://127.0.0.1:9222"),
  ALLOWED_DOMAINS: z
    .string()
    .default("hh.ru")
    .transform((value) =>
      value
        .split(",")
        .map((domain) => domain.trim().toLowerCase())
        .filter(Boolean)
    ),
  DRY_RUN: z
    .string()
    .default("true")
    .transform((value) => value === "true"),
  REQUIRE_CONFIRMATION: z
    .string()
    .default("true")
    .transform((value) => value === "true"),
  BROWSER_ALLOWED_DOMAINS: z.string().default("").transform(parseDomainList),
  BROWSER_DENIED_DOMAINS: z.string().default("").transform(parseDomainList),
  BROWSER_ALLOW_PRIVATE_NETWORK: z
    .string()
    .default("false")
    .transform((value) => value === "true"),
  APPLICATION_STORE_PATH: z.string().default("storage/applications.json")
});

export type AppConfig = z.infer<typeof envSchema>;

export const config: AppConfig = envSchema.parse(process.env);

function parseDomainList(value: string): string[] {
  return value
    .split(",")
    .map((domain) => domain.trim().toLowerCase())
    .filter(Boolean);
}
